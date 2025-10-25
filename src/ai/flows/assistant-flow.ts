
'use server';

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { classifyIntent } from './assistant-intent';
import {
  getEnrolledCoursesWithProgress,
  getAllCourses,
  getAllLearningPaths,
} from '@/firebase/server-functions';
import {
  AssistantInputSchema,
  AssistantOutputSchema,
} from './assistant-schemas';
import { Course, Module } from '@/firebase/courses';
import { AssistantInput } from './assistant-schemas';
import { extractFramesDirect } from '@/firebase/video-service';
import { summarizeVideoLesson } from '@/ai/video-summarizer';

type AssistantOutput = z.infer<typeof AssistantOutputSchema>;

async function buildSuggestionAnswer(userId: string) {
  // tự fetch Firestore thay vì trông chờ tool call ngẫu nhiên
  const [enrolledCourses, allCourses, learningPaths] = await Promise.all([
    getEnrolledCoursesWithProgress(userId),
    getAllCourses(),
    getAllLearningPaths(),
  ]);

  const enrolledIds = new Set(enrolledCourses.map(c => c.id));

  const simplifiedEnrolled = enrolledCourses.map(c => ({
    id: c.id,
    title: c.title,
    description: c.description,
    level: c.level,
    progress: c.progress,
  }));

  const simplifiedAll = allCourses
    .filter(c => !enrolledIds.has(c.id))
    .map((c: Course) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      level: c.level,
    }));

  return {
    enrolledCourses: simplifiedEnrolled,
    allAvailableCourses: simplifiedAll,
    learningPaths,
  };
}

function safeLessonContext(lesson?: any) {
  if (!lesson) return { title: null, contentSnippet: null, fileUrl: null };
  const raw = lesson.content || '';
  const snippet = raw.slice(0, 2000); // tránh prompt quá dài
  return {
    title: lesson.title || null,
    contentSnippet: snippet.length ? snippet : null,
    fileUrl: lesson.fileUrl || null,
  };
}

export async function assistantFlow(input: AssistantInput): Promise<AssistantOutput> {
    // 1. Xác định intent
    const intent = await classifyIntent({ query: input.query });

    // 2. Chuẩn bị context chung
    const { title: lessonTitle, contentSnippet, fileUrl } = safeLessonContext(
      input.contextData?.lesson
    );

    const userProfileText = `
Người dùng:
- Vai trò: ${input.userProfile.role}
- Độ tuổi: ${input.userProfile.ageRange || 'chưa rõ'}
- Kinh nghiệm: ${input.userProfile.experience || 'chưa rõ'}
- Nghề nghiệp: ${input.userProfile.profession || 'chua rõ'}
`.trim();

    // 3. Nhánh theo intent

    // ---- INTENT: suggestion (gợi ý khóa tiếp theo)
    if (intent === 'suggestion') {
      const learningContext = await buildSuggestionAnswer(input.userId);

      const { output } = await ai.generate({
        model: 'googleai/gemini-2.5-flash',
        prompt: `
Bạn là HioTutor, trợ lý học tập của HioAcademy.

NHIỆM VỤ:
- Đề xuất khóa học tiếp theo cho người dùng.
- Chỉ được chọn trong danh sách "allAvailableCourses" bên dưới.
- Trả về JSON đúng schema AssistantOutputSchema:
  {
    "type": "suggestion",
    "content": "mô tả ngắn gọn lý do gợi ý",
    "quiz": [],
    "suggestions": [
      { "title": "...", "link": "/courses/<courseId>" }
    ]
  }

Nếu "allAvailableCourses" rỗng, trả lời lịch sự rằng hiện không có khóa mới phù hợp và KHÔNG được bịa khóa học.

${userProfileText}

Các khóa người dùng đã học (enrolledCourses):
${JSON.stringify(learningContext.enrolledCourses, null, 2)}

Các khóa có thể học tiếp theo (allAvailableCourses):
${JSON.stringify(learningContext.allAvailableCourses, null, 2)}

Lộ trình học (learningPaths):
${JSON.stringify(learningContext.learningPaths, null, 2)}

Câu hỏi người dùng: "${input.query}"
`,
        output: { schema: AssistantOutputSchema },
      });

      return output!;
    }

    // ---- INTENT: summary (tóm tắt bài học hiện tại)
    if (intent === 'summary') {
      // Case 1: lesson có text -> tóm tắt text
      if (contentSnippet) {
        const { output } = await ai.generate({
          model: 'googleai/gemini-2.5-flash',
          prompt: `
    Bạn là HioTutor.
    NHIỆM VỤ:
    - Tóm tắt nội dung bài học hiện tại cho người dùng.
    - Trả về JSON theo schema AssistantOutputSchema với:
      "type": "summary", "content": "<nội dung tóm tắt>"
    
    Thông tin bối cảnh:
    - Khóa học hiện tại: ${input.contextData?.course?.title || 'Không rõ'}
    - Bài học hiện tại: ${lessonTitle || 'Không rõ'}
    - Nội dung bài học (rút gọn):
    ${contentSnippet}
    
    Câu hỏi người dùng: "${input.query}"
    `,
          output: { schema: AssistantOutputSchema },
        });
        return output!;
      }
    
      // ---- Case 2: chỉ có video
      if (fileUrl) {
        try {
          // cố gắng trích frame
          let frames: string[] = [];
          try {
            frames = await extractFramesDirect(fileUrl);
          } catch (frameErr) {
            console.error('[video frame extract failed]', frameErr);
            frames = [];
          }
      
          // Lấy tối đa 4 frame base64 -> inlineData[]
          const imageParts = frames.slice(0, 4).map((dataUrl) => {
            const [header, base64] = dataUrl.split(',');
            const mimeType = header.split(':')[1].split(';')[0]; // "image/jpeg"
            return {
              inlineData: {
                mimeType,
                data: base64,
              },
            };
          });
      
          // Xây prompt đa phương thức cho cùng 1 model flash
          // QUAN TRỌNG: Genkit dùng field `input:` (khác prompt:)
          const { output: visionSummary } = await ai.generate({
            model: 'googleai/gemini-2.5-flash',
            input: [
              {
                text: `
      Bạn là HioTutor.
      NHIỆM VỤ:
      - Nhìn vào các khung hình (nếu có) từ video bài học.
      - Dự đoán bài học này đang dạy điều gì cho học viên mới.
      - Giải thích ngắn gọn, tiếng Việt, thân thiện, dễ hiểu với người mới vào nghề chăm sóc.
      - Tránh bịa chi tiết chuyên môn quá cụ thể nếu không thấy rõ trong ảnh. Thay vào đó mô tả mục tiêu kỹ năng / kiến thức mà người học sẽ nhận được.

      Bối cảnh:
      - Khóa học: ${input.contextData?.course?.title || 'Không rõ'}
      - Bài học: ${lessonTitle || 'Không rõ'}
      - Người học hỏi: "${input.query}"

      Trả về văn bản tóm tắt ngắn (3-5 câu), KHÔNG trả JSON.
                `.trim(),
              },
              ...imageParts,
            ],
          });
      
          const summaryText =
            typeof visionSummary === 'string'
              ? visionSummary.trim()
              : (visionSummary as any)?.text?.trim?.() ||
                (Array.isArray(visionSummary) ? visionSummary.join(' ').trim() : '');
      
          if (summaryText && summaryText.length > 0) {
            return {
              type: 'summary',
              content: summaryText,
              quiz: [],
              suggestions: [],
            };
          }
      
          // nếu model trả về rỗng -> fallback
          const fallbackSummary = `
      Bài học "${lessonTitle || 'không rõ tiêu đề'}" thuộc khóa "${
            input.contextData?.course?.title || 'không rõ khóa học'
          }" tập trung giúp bạn hiểu nội dung cốt lõi và bối cảnh thực tế của công việc chăm sóc. 
      Bạn sẽ nắm được vai trò người chăm sóc, cách ứng xử chuyên nghiệp và vì sao kỹ năng giao tiếp, an toàn và tôn trọng người được chăm sóc là quan trọng.
          `.trim();
      
          return {
            type: 'summary',
            content: fallbackSummary,
            quiz: [],
            suggestions: [],
          };
        } catch (videoError: any) {
          console.error('Video summarize failed:', videoError);
      
          // thay vì trả type:error => vẫn trả type:summary với fallback
          const fallbackSummary = `
      Bài học "${lessonTitle || 'không rõ tiêu đề'}" trong khóa "${
            input.contextData?.course?.title || 'không rõ khóa học'
          }" nói về các nguyên tắc nền tảng trong công việc chăm sóc:
      trách nhiệm nghề nghiệp, thái độ tôn trọng và kỹ năng giao tiếp
      khi làm việc trực tiếp với người cần hỗ trợ. Nội dung hướng tới
      giúp người học hiểu vai trò của mình và tạo sự an toàn, tin tưởng cho khách hàng.
          `.trim();
      
          return {
            type: 'summary',
            content: fallbackSummary,
            quiz: [],
            suggestions: [],
          };
        }
      }
    
      // Case 3: không text, không video
      return {
        type: 'error',
        content:
          'Rất tiếc, bài học này không có nội dung văn bản hay video để tóm tắt.',
        quiz: [],
        suggestions: [],
      };
    }

    // ---- INTENT: quiz (tạo quiz từ bài học)
    if (intent === 'quiz') {
      const { output } = await ai.generate({
        model: 'googleai/gemini-2.5-flash',
        prompt: `
Bạn là HioTutor.

NHIỆM VỤ:
- Đọc và tóm tắt những điểm chính từ nội dung bài học được cung cấp.
- Dựa trên bản tóm tắt đó, tạo 1-3 câu hỏi trắc nghiệm ngắn để kiểm tra sự hiểu biết.
- Mỗi câu hỏi phải có định dạng:
  {
    "question": "...",
    "options": ["A ...", "B ...", "C ...", "D ..."],
    "correctAnswer": "A",
    "explanation": "Vì sao đáp án đó đúng"
  }
- Trả về JSON theo schema AssistantOutputSchema với:
  "type": "quiz",
  "content": "Đây là bài kiểm tra nhanh cho bài học '${lessonTitle || 'hiện tại'}'...",
  "quiz": [ ...các câu hỏi... ],
  "suggestions": []

Nếu không có nội dung (contentSnippet trống), đừng bịa ra câu hỏi. Thay vào đó, hãy tạo một câu hỏi tự đánh giá duy nhất.

NỘI DUNG BÀI HỌC ĐỂ TÓM TẮT VÀ TẠO QUIZ:
---
${contentSnippet || '[KHÔNG CÓ NỘI DUNG VĂN BẢN]'}
---

Câu hỏi của người dùng: "${input.query}"
`,
        output: { schema: AssistantOutputSchema },
      });

      return output!;
    }

    // ---- INTENT: clarification (giải thích / hỏi chung / chào hỏi)
    {
      try {
        const { output } = await ai.generate({
          model: 'googleai/gemini-2.5-flash',
          prompt: `
Bạn là HioTutor, trợ lý học tập thân thiện.

NHIỆM VỤ:
- Sử dụng nội dung bài học được cung cấp để trả lời câu hỏi của người dùng.
- Hãy giải thích một cách đơn giản, ngắn gọn và tập trung vào những gì có trong tài liệu.
- Nếu câu hỏi không liên quan hoặc không thể trả lời từ nội dung đã cho, hãy nói thẳng "Hiện tại mình chưa có thông tin chính xác về điều này trong hệ thống" thay vì bịa ra câu trả lời.
- Trả về JSON đúng schema AssistantOutputSchema với:
  "type": "clarification",
  "content": "<câu trả lời của bạn>",
  "quiz": [],
  "suggestions": []

BỐI CẢNH:
- Người dùng: Vai trò ${input.userProfile.role}, tuổi ${input.userProfile.ageRange || 'không rõ'}, kinh nghiệm ${input.userProfile.experience || 'không rõ'}.
- Khóa học hiện tại: ${input.contextData?.course?.title || 'Không rõ'}
- Bài học hiện tại: ${lessonTitle || 'Không rõ'}

NỘI DUNGi BÀI HỌC ĐỂ THAM CHIẾU:
---
${contentSnippet || '[Không có nội dung văn bản để tham chiếu]'}
---

Câu hỏi của người dùng: "${input.query}"
`,
          output: { schema: AssistantOutputSchema },
        });

        return output!;
      } catch (clarificationError) {
        console.error('Clarification intent error:', clarificationError);
        const message = clarificationError instanceof Error ? clarificationError.message : JSON.stringify(clarificationError);
        return {
          type: 'error',
          content: 'An error occurred in clarification: ' + message,
          quiz: [],
          suggestions: [],
        };
      }
    }
}
