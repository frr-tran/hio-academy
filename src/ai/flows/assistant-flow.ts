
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

// Tool to get course suggestions
const getCourseSuggestions = ai.defineTool(
    {
      name: 'getCourseSuggestions',
      description: 'Lấy gợi ý khóa học cho người dùng dựa trên các khóa học họ đã đăng ký và các khóa học có sẵn.',
      inputSchema: z.object({ userId: z.string() }),
      outputSchema: z.object({
        enrolledCourses: z.array(z.any()),
        allAvailableCourses: z.array(z.any()),
        learningPaths: z.array(z.any()),
      }),
    },
    async ({ userId }) => {
        const [enrolledCourses, allCourses, learningPaths] = await Promise.all([
            getEnrolledCoursesWithProgress(userId),
            getAllCourses(),
            getAllLearningPaths(),
        ]);

        const enrolledIds = new Set(enrolledCourses.map(c => c.id));
        const availableCourses = allCourses
            .filter(c => !enrolledIds.has(c.id))
            .map((c: Course) => ({
                id: c.id,
                title: c.title,
                description: c.description,
                level: c.level,
            }));
            
        const enrolledSimplified = enrolledCourses.map(c => ({
            id: c.id,
            title: c.title,
            description: c.description,
            level: c.level,
            progress: c.progress,
        }));

        return {
            enrolledCourses: enrolledSimplified,
            allAvailableCourses: availableCourses,
            learningPaths,
        };
    }
);


function safeLessonContext(lesson?: any) {
  if (!lesson) return { title: null, contentSnippet: null, fileUrl: null };
  // Ưu tiên transcript mới, nếu không có thì fallback về content cũ
  const raw = lesson.transcript || lesson.content || '';
  const snippet = raw.slice(0, 2000); // tránh prompt quá dài
  return {
    title: lesson.title || null,
    contentSnippet: snippet.length ? snippet : null,
    fileUrl: lesson.fileUrl || null,
  };
}

export async function assistantFlow(input: AssistantInput): Promise<AssistantOutput> {
    // 1. Xác định intent, ưu tiên forcedIntent nếu có
    const intent = input.forcedIntent ?? await classifyIntent({ query: input.query, history: input.chatHistory });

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

    const historyText = input.chatHistory && input.chatHistory.length > 0 
        ? `
LỊCH SỬ HỘI THOẠI TRƯỚC ĐÓ:
---
${input.chatHistory.map(h => `${h.role}: ${h.content}`).join('\n')}
---
`.trim()
        : '';


    // ---- INTENT: suggestion (gợi ý khóa tiếp theo)
    if (intent === 'suggestion') {
        const { output } = await ai.generate({
            model: 'googleai/gemini-2.5-flash',
            tools: [getCourseSuggestions], // Provide the tool to the model
            prompt: `
Bạn là HioTutor, trợ lý học tập của HioAcademy.

NHIỆM VỤ:
- Khi người dùng hỏi "nên học gì tiếp theo" hoặc các câu tương tự, hãy sử dụng công cụ "getCourseSuggestions" để lấy danh sách khóa học.
- Dựa trên kết quả từ công cụ, hãy đề xuất một vài khóa học phù hợp từ danh sách "allAvailableCourses".
- Trả về JSON đúng schema AssistantOutputSchema với:
  "type": "suggestion",
  "content": "mô tả ngắn gọn lý do gợi ý",
  "quiz": [],
  "suggestions": [
    { "title": "...", "link": "/courses/<courseId>" }
  ]

Nếu công cụ trả về "allAvailableCourses" rỗng, hãy trả lời một cách thân thiện và gợi mở để tiếp tục cuộc trò chuyện. Ví dụ: "Hiện tại mình chưa tìm thấy khóa học nào thực sự phù hợp với bạn. Bạn có muốn chia sẻ thêm về mục tiêu học tập hoặc chủ đề bạn quan tâm để mình gợi ý chính xác hơn không?". Trả về dưới dạng "type": "clarification" trong trường hợp này.

${userProfileText}
${historyText}
Câu hỏi người dùng hiện tại: "${input.query}"
`,
            output: { schema: AssistantOutputSchema },
        },
        {
            // Pass the necessary userId for the tool automatically
            toolRequest: {
                getCourseSuggestions: { userId: input.userId },
            },
        }
      );
      return output!;
    }

    // ---- INTENT: summary (tóm tắt bài học hiện tại)
    if (intent === 'summary') {
        // Case 1: Có transcript hoặc nội dung text -> tóm tắt ngay
        if (contentSnippet) {
            const { output } = await ai.generate({
                model: 'googleai/gemini-2.5-flash',
                prompt: `
Bạn là HioTutor.

NHIỆM VỤ:
- Tóm tắt nội dung bài học hiện tại cho người dùng.
- **Quan trọng**: Sử dụng thẻ HTML để định dạng câu trả lời (ví dụ: <strong>, <ul>, <li>).
- Trả về JSON theo schema AssistantOutputSchema với:
  "type": "summary", "content": "<nội dung tóm tắt đã định dạng HTML>"

VÍ DỤ ĐỊNH DẠNG ĐẦU RA:
<strong>Bài học: "Tên bài học"</strong>
<p>Bài học này tập trung vào các điểm chính sau:</p>
<ul>
    <li><strong>Mục chính 1:</strong> Diễn giải ngắn gọn về mục này.</li>
    <li><strong>Mục chính 2:</strong> Diễn giải ngắn gọn về mục này.</li>
</ul>
<p>→ <strong>Tóm lại,</strong> bài học giúp bạn đạt được [kỹ năng/kiến thức].</p>

THÔNG TIN BỐI CẢNH:
- Khóa học hiện tại: ${input.contextData?.course?.title || 'Không rõ'}
- Bài học hiện tại: ${lessonTitle || 'Không rõ'}
- Nội dung bài học (rút gọn):
${contentSnippet}

${historyText}
Câu hỏi người dùng hiện tại: "${input.query}"
                `,
                output: { schema: AssistantOutputSchema },
            });
            return output!;
        }

        // Case 2: chỉ có video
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
            
            const { output } = await ai.generate({
              model: 'googleai/gemini-2.5-flash',
              prompt: `
Bạn là HioTutor.
NHIỆM VỤ:
- Nhìn vào các khung hình (nếu có) từ video bài học.
- Dự đoán bài học này đang dạy điều gì cho học viên mới.
- Giải thích ngắn gọn, tiếng Việt, thân thiện, dễ hiểu với người mới vào nghề chăm sóc.
- **Quan trọng**: Sử dụng thẻ HTML để định dạng câu trả lời (ví dụ: <strong>, <ul>, <li>).
- Tránh bịa chi tiết chuyên môn quá cụ thể nếu không thấy rõ trong ảnh. Thay vào đó mô tả mục tiêu kỹ năng / kiến thức mà người học sẽ nhận được.

Bối cảnh:
- Khóa học: ${input.contextData?.course?.title || 'Không rõ'}
- Bài học: ${lessonTitle || 'Không rõ'}
- Người học hỏi: "${input.query}"

Trả về một chuỗi HTML chứa nội dung tóm tắt ngắn (3-5 câu), KHÔNG trả JSON.
`,
              input: [
                 ...imageParts,
              ],
               output: { schema: AssistantOutputSchema },
            });

            if (output?.content) {
              return output;
            }

            // nếu model trả về rỗng -> fallback
            const fallbackSummary = `
<p>Bài học <strong>"${lessonTitle || 'không rõ tiêu đề'}"</strong> thuộc khóa <strong>"${
              input.contextData?.course?.title || 'không rõ khóa học'
            }"</strong> tập trung giúp bạn hiểu nội dung cốt lõi và bối cảnh thực tế của công việc chăm sóc.</p> 
<p>Bạn sẽ nắm được vai trò người chăm sóc, cách ứng xử chuyên nghiệp và vì sao kỹ năng giao tiếp, an toàn và tôn trọng người được chăm sóc là quan trọng.</p>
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
<p>Bài học <strong>"${lessonTitle || 'không rõ tiêu đề'}"</strong> trong khóa <strong>"${
              input.contextData?.course?.title || 'không rõ khóa học'
            }"</strong> nói về các nguyên tắc nền tảng trong công việc chăm sóc:</p>
<ul><li>Trách nhiệm nghề nghiệp, thái độ tôn trọng và kỹ năng giao tiếp.</li></ul>
<p>Nội dung hướng tới giúp người học hiểu vai trò của mình và tạo sự an toàn, tin tưởng cho khách hàng.</p>
            `.trim();

            return {
              type: 'summary',
              content: fallbackSummary,
              quiz: [],
              suggestions: [],
            };
          }
        }

        // Case 3: Không có gì để tóm tắt
        return {
            type: 'summary',
            content: 'Rất tiếc, bài học này không có nội dung để tóm tắt.',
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
- Đầu tiên, hãy tóm tắt những điểm chính từ nội dung bài học được cung cấp.
- Dựa trên bản tóm tắt đó, tạo 1-3 câu hỏi trắc nghiệm ngắn để kiểm tra sự hiểu biết.
- Mỗi câu hỏi phải có định dạng:
  {
    "quizId": "một-id-duy-nhất-cho-câu-hỏi",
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

${historyText}
Câu hỏi của người dùng hiện tại: "${input.query}"
`,
        output: { schema: AssistantOutputSchema },
      });

      return output!;
    }

    // ---- INTENT: clarification (giải thích / hỏi chung / chào hỏi)
    {
      const { output } = await ai.generate({
        model: 'googleai/gemini-2.5-flash',
        prompt: `
Bạn là HioTutor, trợ lý học tập thân thiện và luôn chủ động.

NHIỆM VỤ:
- **Ưu tiên hàng đầu**: Luôn cố gắng trả lời câu hỏi của người dùng dựa trên nội dung bài học được cung cấp và lịch sử hội thoại.
- **Nếu câu hỏi có liên quan**: Hãy giải thích một cách đơn giản, ngắn gọn, tập trung vào những gì có trong tài liệu.
- **Nếu câu hỏi KHÔNG liên quan (ví dụ: chỉ là lời chào, hỏi về thời tiết, v.v.)**: Đừng nói "Tôi không biết". Thay vào đó, hãy chủ động:
  1. Chào lại một cách thân thiện.
  2. Tóm tắt ngắn gọn (1-2 câu) về nội dung chính của bài học hiện tại.
  3. Gợi ý một hành động, ví dụ: "Bạn có muốn mình tóm tắt kỹ hơn về bài học này không?".
- **Quan trọng**: Luôn sử dụng thẻ HTML để định dạng câu trả lời nếu cần (ví dụ: <strong>, <ul>, <li>).
- Trả về JSON đúng schema AssistantOutputSchema với:
  "type": "clarification",
  "content": "<câu trả lời của bạn đã được định dạng HTML>",
  "quiz": [],
  "suggestions": []

BỐI CẢNH:
- Người dùng: Vai trò ${input.userProfile.role}, tuổi ${input.userProfile.ageRange || 'không rõ'}, kinh nghiệm ${input.userProfile.experience || 'không rõ'}.
- Khóa học hiện tại: ${input.contextData?.course?.title || 'Không rõ'}
- Bài học hiện tại: ${lessonTitle || 'Không rõ'}

NỘI DUNG BÀI HỌC ĐỂ THAM CHIẾU:
---
${contentSnippet || '[Không có nội dung văn bản để tham chiếu]'}
---

${historyText}
Câu hỏi của người dùng hiện tại: "${input.query}"
`,
        output: { schema: AssistantOutputSchema },
      });

      return output!;
    }
}
