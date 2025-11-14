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
import { extractFramesDirect } from '@/firebase/video-service';

type AssistantOutput = z.infer<typeof AssistantOutputSchema>;

// Tool to get course suggestions
const getCourseSuggestions = ai.defineTool(
  {
    name: 'getCourseSuggestions',
    description:
      'Get course suggestions for a user based on their enrolled courses and all available courses.',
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
  const raw = lesson.transcript || lesson.content || '';
  const snippet = raw.slice(0, 2000);
  return {
    title: lesson.title || null,
    contentSnippet: snippet.length ? snippet : null,
    fileUrl: lesson.fileUrl || null,
  };
}

// Helper: run generate returning plain text, then validate with Zod
async function runAndParse(prompt: string): Promise<AssistantOutput> {
  const res = await ai.generate(prompt); // overload 1: string
  // res may be string or object depending on your wrapper; ensure stringification
  const text = typeof res === 'string' ? res : JSON.stringify(res);
  // Try JSON parse then zod-validate; if not JSON, wrap as clarification
  try {
    const json = JSON.parse(text);
    return AssistantOutputSchema.parse(json);
  } catch {
    // If the model returned plain HTML/text, wrap safely
    return AssistantOutputSchema.parse({
      type: 'clarification',
      content: text,
      quiz: [],
      suggestions: [],
    });
  }
}

// Helper: same but for multimodal parts
async function runPartsAndParse(parts: Array<{ text?: string; media?: any }>): Promise<AssistantOutput> {
  const res = await ai.generate(parts); // overload 2: parts[]
  const text = typeof res === 'string' ? res : JSON.stringify(res);
  try {
    const json = JSON.parse(text);
    return AssistantOutputSchema.parse(json);
  } catch {
    return AssistantOutputSchema.parse({
      type: 'summary',
      content: text,
      quiz: [],
      suggestions: [],
    });
  }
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
You are HioTutor, a learning assistant for HioAcademy. Your response MUST be in ${outputLanguage}.

TASK:
- Based on the provided tool result JSON, suggest a few relevant courses from "allAvailableCourses".
- Return JSON following AssistantOutputSchema:
  {
    "type": "suggestion",
    "content": "<brief explanation>",
    "quiz": [],
    "suggestions": [
      { "title": "...", "link": "/courses/<courseId>" }
    ]
  }

If "allAvailableCourses" is empty, respond friendly and conversationally asking for more details,
and return:
  { "type": "clarification", "content": "<message>", "quiz": [], "suggestions": [] }

${userProfileText}
${historyText}
Current user query: "${input.query}"

TOOL getCourseSuggestions RESULT (JSON):
${JSON.stringify(toolResult)}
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
        let frames: string[] = [];
        try {
          frames = await extractFramesDirect(fileUrl);
        } catch (frameErr) {
          console.error('[video frame extract failed]', frameErr);
          frames = [];
        }

        const imageParts = frames.slice(0, 4).map((dataUrl) => ({
          media: { url: dataUrl }, // data URL allowed
        }));

        const parts = [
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