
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
      description: 'Get course suggestions for a user based on their enrolled courses and all available courses.',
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

        const enrolledIds = new Set(enrolledCourses.map((c: any) => c.id));
        const availableCourses = allCourses
            .filter((c: Course) => !enrolledIds.has(c.id))
            .map((c: Course) => ({
                id: c.id,
                title: c.title,
                description: c.description,
                level: c.level,
            }));
            
        const enrolledSimplified = enrolledCourses.map((c: any) => ({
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
    const intent = input.forcedIntent ?? await classifyIntent({ query: input.query, history: input.chatHistory || [], language: input.language });

    const outputLanguage = input.language === 'vi' ? 'Vietnamese' : 'English';

    // 2. Chuẩn bị context chung
    const { title: lessonTitle, contentSnippet, fileUrl } = safeLessonContext(
      input.contextData?.lesson
    );

    const userProfileText = `
User Profile:
- Role: ${input.userProfile.role}
- Age Range: ${input.userProfile.ageRange || 'not specified'}
- Experience: ${input.userProfile.experience || 'not specified'}
- Profession: ${input.userProfile.profession || 'not specified'}
`.trim();

    const historyText = input.chatHistory && input.chatHistory.length > 0 
        ? `
PREVIOUS CONVERSATION HISTORY:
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
You are HioTutor, a learning assistant for HioAcademy. Your response MUST be in ${outputLanguage}.

TASK:
- When the user asks "what should I learn next" or similar, use the "getCourseSuggestions" tool to get course lists.
- Based on the tool's results, suggest a few relevant courses from the "allAvailableCourses" list.
- Return a JSON object following AssistantOutputSchema with:
  "type": "suggestion",
  "content": "a brief explanation for the suggestions",
  "quiz": [],
  "suggestions": [
    { "title": "...", "link": "/courses/<courseId>" }
  ]

If the tool returns an empty "allAvailableCourses" list, respond friendly and conversationally. For example: "I can't find any suitable courses for you right now. Would you like to share more about your learning goals or interests so I can provide better suggestions?". Return this as "type": "clarification" in that case.

${userProfileText}
${historyText}
Current user query: "${input.query}"
`,
            output: { schema: AssistantOutputSchema },
            toolRequest: {
                tool: 'getCourseSuggestions',
                input: { userId: input.userId },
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
You are HioTutor. Your response MUST be in ${outputLanguage}.

TASK:
- Summarize the current lesson content for the user.
- **Important**: Use HTML tags for formatting (e.g., <strong>, <ul>, <li>).
- Return a JSON object according to AssistantOutputSchema with:
  "type": "summary", "content": "<HTML-formatted summary content>"

EXAMPLE OUTPUT FORMAT:
<strong>Lesson: "Lesson Title"</strong>
<p>This lesson focuses on the following key points:</p>
<ul>
    <li><strong>Main Point 1:</strong> Brief explanation of this point.</li>
    <li><strong>Main Point 2:</strong> Brief explanation of this point.</li>
</ul>
<p>→ <strong>In summary,</strong> this lesson helps you achieve [skill/knowledge].</p>

CONTEXT:
- Current Course: ${input.contextData?.course?.title || 'Unknown'}
- Current Lesson: ${lessonTitle || 'Unknown'}
- Lesson Content (snippet):
${contentSnippet}

${historyText}
Current user query: "${input.query}"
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
                media: {
                  url: dataUrl
                },
              };
            });
            
            const { output } = await ai.generate({
              model: 'googleai/gemini-2.5-flash',
              prompt: [
                {
                  text: `
You are HioTutor. Your response MUST be in ${outputLanguage}.
TASK:
- Look at the provided frames from the lesson video.
- Predict what this lesson is teaching a new student.
- Explain briefly, in a friendly and easy-to-understand manner for someone new to the caregiving profession.
- **Important**: Use HTML tags for formatting (e.g., <strong>, <ul>, <li>).
- Avoid making up specific technical details not visible in the images. Instead, describe the skill/knowledge goals the learner will achieve.

Context:
- Course: ${input.contextData?.course?.title || 'Unknown'}
- Lesson: ${lessonTitle || 'Unknown'}
- User query: "${input.query}"

Return an HTML string containing a short summary (3-5 sentences), NOT a JSON object.
`
                },
                 ...imageParts,
              ],
               output: { schema: AssistantOutputSchema },
            });

            if (output?.content) {
              return output;
            }

            // nếu model trả về rỗng -> fallback
            const fallbackSummary = `
<p>The lesson <strong>"${lessonTitle || 'untitled'}"</strong> in the <strong>"${
              input.contextData?.course?.title || 'unknown course'
            }"</strong> course focuses on helping you understand the core content and practical context of caregiving work.</p> 
<p>You will grasp the role of a caregiver, how to behave professionally, and why communication, safety, and respect for the person being cared for are important.</p>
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
<p>The lesson <strong>"${lessonTitle || 'untitled'}"</strong> in the <strong>"${
              input.contextData?.course?.title || 'unknown course'
            }"</strong> covers the fundamental principles of caregiving:</p>
<ul><li>Professional responsibilities, an attitude of respect, and communication skills.</li></ul>
<p>The content aims to help learners understand their role and create a safe, trusting environment for clients.</p>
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
            content: 'Sorry, this lesson has no content to summarize.',
            quiz: [],
            suggestions: [],
        };
    }


    // ---- INTENT: quiz (tạo quiz từ bài học)
    if (intent === 'quiz') {
      const { output } = await ai.generate({
        model: 'googleai/gemini-2.5-flash',
        prompt: `
You are HioTutor. Your response MUST be in ${outputLanguage}.

TASK:
- First, summarize the key points from the provided lesson content.
- Based on that summary, create 1-3 short multiple-choice questions to test understanding.
- Each question must have the format:
  {
    "quizId": "a-unique-id-for-the-question",
    "question": "...",
    "options": ["A ...", "B ...", "C ...", "D ..."],
    "correctAnswer": "A",
    "explanation": "Why that answer is correct"
  }
- Return a JSON object according to AssistantOutputSchema with:
  "type": "quiz",
  "content": "Here is a quick quiz for the lesson '${lessonTitle || 'current'}'...",
  "quiz": [ ...the questions... ],
  "suggestions": []

If there is no content (contentSnippet is empty), do not invent questions. Instead, create a single self-assessment question.

LESSON CONTENT TO SUMMARIZE AND CREATE QUIZ FROM:
---
${contentSnippet || '[NO TEXT CONTENT PROVIDED]'}
---

${historyText}
Current user query: "${input.query}"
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
You are HioTutor, a friendly and proactive learning assistant. Your response MUST be in ${outputLanguage}.

TASK:
- **Top Priority**: Always try to answer the user's question based on the provided lesson content and conversation history.
- **If the question is relevant**: Explain simply, concisely, focusing on what is in the material.
- **If the question is NOT relevant (e.g., just a greeting, asking about the weather, etc.)**: Do not say "I don't know." Instead, be proactive:
  1. Greet back in a friendly manner.
  2. Briefly summarize (1-2 sentences) the main content of the current lesson.
  3. Suggest an action, for example: "Would you like me to summarize this lesson in more detail?".
- **Important**: Always use HTML tags for formatting if needed (e.g., <strong>, <ul>, <li>).
- Return a JSON object according to AssistantOutputSchema with:
  "type": "clarification",
  "content": "<your HTML-formatted answer>",
  "quiz": [],
  "suggestions": []

CONTEXT:
- User: Role ${input.userProfile.role}, age ${input.userProfile.ageRange || 'unknown'}, experience ${input.userProfile.experience || 'unknown'}.
- Current Course: ${input.contextData?.course?.title || 'Unknown'}
- Current Lesson: ${lessonTitle || 'Unknown'}

LESSON CONTENT FOR REFERENCE:
---
${contentSnippet || '[No text content to reference]'}
---

${historyText}
Current user query: "${input.query}"
`,
        output: { schema: AssistantOutputSchema },
      });

      return output!;
    }
}

    