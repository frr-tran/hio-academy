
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
import { Course } from '@/firebase/courses';
import { AssistantInput } from './assistant-schemas';
// Do not import video service at top level. It will be imported dynamically.
// import { extractFramesDirect } from '@/firebase/video-service';

type AssistantOutput = z.infer<typeof AssistantOutputSchema>;
type Part =
  | { text: string }
  | { media: { url: string; contentType?: string } };

// Tool to get course suggestions
const getCourseSuggestions = ai.defineTool(
  {
    name: 'getCourseSuggestions',
    description:
      'Get course suggestions for a user based on their enrolled courses, all available courses, and available learning paths.',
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
  let raw = '';
  if (lesson.transcript) {
    if(typeof lesson.transcript === 'string') raw = lesson.transcript;
    else if(typeof lesson.transcript === 'object' && (lesson.transcript.vi || lesson.transcript.en)) {
      raw = lesson.transcript.vi || lesson.transcript.en;
    }
  }
  if (!raw && lesson.content) {
    raw = lesson.content;
  }
  const snippet = raw.slice(0, 2000);
  return {
    title: lesson.title || null,
    contentSnippet: snippet.length ? snippet : null,
    fileUrl: lesson.fileUrl || null,
  };
}

// Helper: run generate returning plain text, then validate with Zod
async function runAndParse(prompt: string): Promise<AssistantOutput> {
  const { output } = await ai.generate({
    model: 'googleai/gemini-2.5-flash',
    prompt: prompt,
    output: { schema: AssistantOutputSchema },
  });
  if (!output) {
     return {
      type: 'clarification',
      content: "Rất tiếc, tôi không thể tạo phản hồi ngay lúc này.",
      quiz: [],
      suggestions: [],
    };
  }
  return output;
}

// Helper: same but for multimodal parts
async function runPartsAndParse(parts: Part[]): Promise<AssistantOutput> {
  const { output } = await ai.generate({
    model: 'googleai/gemini-2.5-flash',
    prompt: parts,
    output: { schema: AssistantOutputSchema },
  });
   if (!output) {
     return {
      type: 'summary',
      content: "Rất tiếc, tôi không thể tạo phản hồi từ nội dung được cung cấp.",
      quiz: [],
      suggestions: [],
    };
  }
  return output;
}

export async function assistantFlow(input: AssistantInput): Promise<AssistantOutput> {
  const intent =
    input.forcedIntent ??
    (await classifyIntent({
      query: input.query,
      history: input.chatHistory || [],
      language: input.language,
    }));

  const outputLanguage = input.language === 'vi' ? 'Vietnamese' : 'English';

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

  const historyText =
    input.chatHistory && input.chatHistory.length > 0
      ? `
PREVIOUS CONVERSATION HISTORY:
---
${input.chatHistory.map((h) => `${h.role}: ${h.content}`).join('\n')}
---
`.trim()
      : '';

  // suggestion
  if (intent === 'suggestion') {
    // Call the tool directly in TS, then hand the JSON to the model
    const toolResult = await getCourseSuggestions({ userId: input.userId });

     const prompt = `
You are HioTutor, a friendly and intelligent learning advisor for HioAcademy. Your response MUST be in ${outputLanguage}.

TASK:
- Your primary goal is to provide personalized course suggestions.
- Analyze all the provided data: the user's profile, their enrolled courses, all available courses, and the defined learning paths.
- A "learning path" is a curated sequence of courses for a specific user profile (e.g., a path for new nurses). Check if the user's profile matches any learning path criteria.
- If the user fits a learning path and hasn't enrolled in its courses, prioritize suggesting courses from that path.
- If no learning path matches, or they've completed it, suggest other relevant courses from "allAvailableCourses" that complement their existing skills and profile.
- Return a JSON object following AssistantOutputSchema. The "content" should be a brief, friendly explanation of WHY you are suggesting these courses.
  {
    "type": "suggestion",
    "content": "<Your brief explanation for the suggestions>",
    "quiz": [],
    "suggestions": [
      { "title": "...", "link": "/courses/<courseId>" }
    ]
  }

If "allAvailableCourses" is empty, respond conversationally that there are no new courses and return:
  { "type": "clarification", "content": "<message>", "quiz": [], "suggestions": [] }

CONTEXT:
${userProfileText}
${historyText}
Current user query: "${input.query}"

DATA FOR ANALYSIS (JSON):
${JSON.stringify(toolResult, null, 2)}
`.trim();

    const output = await runAndParse(prompt);

    // Ensure suggestions have proper links if model responded correctly
    if (output.type === 'suggestion' && Array.isArray(output.suggestions)) {
      output.suggestions = output.suggestions.map((s: any) => ({
        title: s.title,
        link: s.link || (s.id ? `/courses/${s.id}` : '/courses'),
      }));
    }

    return output;
  }

  // summary
  if (intent === 'summary') {
    if (contentSnippet) {
      const prompt = `
You are HioTutor. Your response MUST be in ${outputLanguage}.

TASK:
- Summarize the current lesson content for the user.
- Use HTML tags for formatting (e.g., <strong>, <ul>, <li>).
- Return a JSON according to AssistantOutputSchema with:
  "type": "summary", "content": "<HTML-formatted summary content>", "quiz": [], "suggestions": []

CONTEXT:
- Current Course: ${input.contextData?.course?.title || 'Unknown'}
- Current Lesson: ${lessonTitle || 'Unknown'}
- Lesson Content (snippet):
${contentSnippet}

${historyText}
Current user query: "${input.query}"
`.trim();

      return await runAndParse(prompt);
    }

    if (fileUrl) {
      try {
        // DYNAMIC IMPORT of video service
        const { extractFramesDirect } = await import('@/firebase/video-service');
        let frames: string[] = [];
        try {
          frames = await extractFramesDirect(fileUrl);
        } catch (frameErr) {
          console.error('[video frame extract failed]', frameErr);
          frames = [];
        }

        const imageParts: Part[] = frames.slice(0, 4).map((dataUrl) => ({
          media: { url: dataUrl }, // data URL allowed
        }));

        const parts: Part[] = [
          {
            text: `
You are HioTutor. Your response MUST be in ${outputLanguage}.
TASK:
- Look at the provided frames from the lesson video.
- Predict what this lesson is teaching a new student.
- Explain briefly, in a friendly and easy-to-understand manner for someone new to the caregiving profession.
- Use HTML tags for formatting (e.g., <strong>, <ul>, <li>).
- Avoid making up specific technical details not visible in the images. Instead, describe the skill/knowledge goals the learner will achieve.

Context:
- Course: ${input.contextData?.course?.title || 'Unknown'}
- Lesson: ${lessonTitle || 'Unknown'}
- User query: "${input.query}"

Return a JSON object conforming to AssistantOutputSchema with:
{ "type": "summary", "content": "<HTML string>", "quiz": [], "suggestions": [] }
`.trim(),
          },
          ...imageParts,
        ];

        const output = await runPartsAndParse(parts);
        if (output?.content) return output;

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

    return {
      type: 'summary',
      content: 'Sorry, this lesson has no content to summarize.',
      quiz: [],
      suggestions: [],
    };
  }

  // quiz
  if (intent === 'quiz') {
    const prompt = `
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
`.trim();

    const output = await runAndParse(prompt);
    return output;
  }

  // clarification
  const prompt = `
You are HioTutor, a friendly and proactive learning assistant. Your response MUST be in ${outputLanguage}.

TASK:
- Top Priority: Always try to answer the user's question based on the provided lesson content and conversation history.
- If the question is relevant: Explain simply, concisely, focusing on what is in the material.
- If the question is NOT relevant (e.g., just a greeting, asking about the weather, etc.)):
  1. Greet back in a friendly manner.
  2. Briefly summarize (1-2 sentences) the main content of the current lesson.
  3. Suggest an action, for example: "Would you like me to summarize this lesson in more detail?".
- Use HTML tags for formatting when helpful (e.g., <strong>, <ul>, <li>).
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
`.trim();

  const output = await runAndParse(prompt);
  return output;
}
