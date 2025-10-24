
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
import { videoFrameExtractorTool } from '@/firebase/video-service';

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
        const visionModel = 'googleai/gemini-pro-vision';

        // Case 1: Text-based lesson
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
        
        // Case 2: Video-based lesson
        if (fileUrl) {
             try {
                // Step 1: Explicitly call the tool to get the frames
                const toolResponse = await ai.generate({
                    model: visionModel,
                    tools: [videoFrameExtractorTool],
                    prompt: `Chỉ gọi công cụ videoFrameExtractorTool với URL này: ${fileUrl}. Không làm gì khác.`,
                    output: 'tool' // Force tool output
                });
                
                const toolOutput = toolResponse.output;
                if (!toolOutput || toolOutput.length === 0 || toolOutput[0].toolName !== 'videoFrameExtractorTool' || !toolOutput[0].output) {
                    throw new Error("Tool call to extract video frames failed or returned no output.");
                }

                const frames = toolOutput[0].output as string[];

                const finalPrompt = [
                  { text: `Bạn là HioTutor. Dựa vào các khung hình từ video bài học được cung cấp, hãy mô tả và tóm tắt lại nội dung chính của video. Trả lời bằng tiếng Việt. Câu hỏi của người dùng là: "${input.query}"` },
                  ...frames.map(frame => ({ media: { url: frame } }))
                ];

                // Step 2: Pass the frames to the model for summarization
                const summaryResponse = await ai.generate({
                    model: visionModel,
                    prompt: finalPrompt,
                });
                
                const summaryText = summaryResponse.text;
                if (!summaryText) {
                  throw new Error("Video summarization returned no text.");
                }

                // Manually construct the output object
                return {
                    type: 'summary',
                    content: summaryText,
                    quiz: [],
                    suggestions: [],
                };

            } catch (videoError) {
                console.log("Video processing error:", videoError);
                return {
                    type: 'error',
                    content: 'Rất tiếc, mình đã gặp lỗi khi phân tích video. Có thể video bị hỏng hoặc định dạng không được hỗ trợ.',
                    quiz: [],
                    suggestions: [],
                };
            }
        }
        
        // Case 3: No content
        return {
            type: 'error',
            content: 'Rất tiếc, bài học này không có nội dung văn bản hay video để tóm tắt.',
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
    }
}
