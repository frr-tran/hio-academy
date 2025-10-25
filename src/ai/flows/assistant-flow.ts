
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
- Nghề nghiệp: ${input.userProfile.profession || 'chưa rõ'}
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
    
      // Case 2: chỉ có video
      if (fileUrl) {
        try {
          const frames = await extractFramesDirect(fileUrl);
          if (!frames || frames.length === 0) {
            throw new Error('No frames extracted from video');
          }
    
          const limitedFrames = frames.slice(0, 4);
    
          const multimodalInput = [
            {
              text: `
    Bạn là HioTutor.
    NHIỆM VỤ:
    - Dựa trên các khung hình từ video bài học, hãy mô tả video đang dạy gì.
    - Viết tóm tắt ngắn gọn, tiếng Việt, dễ hiểu cho người học mới.
    - KHÔNG bịa các thông tin không thể suy ra.
    
    Bối cảnh:
    - Khóa học: ${input.contextData?.course?.title || 'Không rõ'}
    - Bài học: ${lessonTitle || 'Không rõ'}
    - Câu hỏi người dùng: "${input.query}"
    
    Chỉ trả về đoạn tóm tắt, KHÔNG trả JSON.
              `.trim(),
            },
            ...limitedFrames.map((dataUrl) => {
              const [header, base64] = dataUrl.split(',');
              const mimeType = header.split(':')[1].split(';')[0];
              return {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              };
            }),
          ];
    
          const { output: visionSummary } = await ai.generate({
            model: 'googleai/gemini-pro-vision',
            input: multimodalInput,
          });
    
          if (!visionSummary || typeof visionSummary !== 'string') {
            throw new Error('Vision model returned empty output');
          }
    
          return {
            type: 'summary',
            content: visionSummary.trim(),
            quiz: [],
            suggestions: [],
          };
        } catch (videoError: any) {
            console.error('Video processing error:', videoError);
            const isFfmpegFail =
              (videoError?.code === 'ENOENT' ||
              /ffmpeg/i.test(String(videoError?.message || '')));

            return {
                type: 'error',
                content: isFfmpegFail 
                    ? 'Xin lỗi, hệ thống phân tích video chưa được bật trên máy chủ.'
                    : `Rất tiếc, mình đã gặp lỗi khi phân tích video. (${videoError.message})`,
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
- Tạo 1-3 câu hỏi trắc nghiệm ngắn dựa trên nội dung bài học.
- Mỗi câu hỏi có dạng:
  {
    "question": "...",
    "options": ["A ...", "B ...", "C ...", "D ..."],
    "correctAnswer": "A",
    "explanation": "Vì sao đáp án đúng"
  }
- Trả về JSON theo schema AssistantOutputSchema với:
  "type": "quiz",
  "content": "Bài kiểm tra nhanh cho bài học ...",
  "quiz": [ ...questions... ],
  "suggestions": []

Nếu không có contentSnippet (tức là bài học chỉ là video chưa có transcript),
đừng bịa quiz. Thay vào đó hãy trả về 1 câu hỏi duy nhất kiểu "Bạn đã hiểu
khái niệm chính của bài học chưa?" với options là mức tự đánh giá.

Bối cảnh bài học:
- Bài học: ${lessonTitle || 'Không rõ'}
- Nội dung (snippet):
${contentSnippet || '[KHÔNG CÓ NỘI DUNG / VIDEO CHƯA ĐƯỢC CHUYỂN THÀNH VĂN BẢN]'}

Câu hỏi người dùng: "${input.query}"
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
- Giải thích câu hỏi của người dùng bằng ngôn ngữ đơn giản, ngắn gọn.
- Nếu câu hỏi liên quan đến bài học hiện tại, bạn có thể tham chiếu nội dungSnippet.
- Nếu bạn không chắc, hãy nói thẳng "Hiện tại mình chưa có thông tin chính xác trong hệ thống" thay vì bịa.
- Trả về JSON đúng schema AssistantOutputSchema với:
  "type": "clarification",
  "content": "<câu trả lời>",
  "quiz": [],
  "suggestions": []

Ngữ cảnh chung:
${userProfileText}

Khóa học hiện tại: ${input.contextData?.course?.title || 'Không rõ'}
Bài học hiện tại: ${lessonTitle || 'Không rõ'}
Nội dung bài học (snippet 2k ký tự):
${contentSnippet || '[không có nội dung văn bản để tham chiếu]'}

Câu hỏi người dùng: "${input.query}"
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
