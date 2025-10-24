'use server';
/**
 * @fileOverview The main AI assistant flow for HioTutor.
 * This flow orchestrates various learning assistance tasks based on user queries and context.
 *
 * - assistantFlow - The primary function that routes requests to the correct tool.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import {
  getEnrolledCoursesWithProgress,
  CourseWithProgress,
  getAllCourses,
  Course,
} from '@/firebase/courses';
import { getAllLearningPaths } from '@/firebase/learning-paths';
import {
  AssistantInput,
  AssistantInputSchema,
  AssistantOutputSchema,
  CourseSchema,
} from './assistant-schemas';


// Tool to get user's learning context (enrolled courses, progress)
const getUserLearningContext = ai.defineTool(
  {
    name: 'getUserLearningContext',
    description: "Retrieves the user's enrolled courses, their progress, available learning paths, and all available courses in the academy. Use this to understand what the user is currently learning, what they have completed, and what is available for them to learn next.",
    inputSchema: z.object({ userId: z.string() }),
    outputSchema: z.object({
      enrolledCourses: z.array(CourseSchema),
      allAvailableCourses: z.array(CourseSchema),
      learningPaths: z.array(z.any()),
    }),
  },
  async ({ userId }) => {
    const [enrolledCourses, allCourses, learningPaths] = await Promise.all([
      getEnrolledCoursesWithProgress(userId),
      getAllCourses(), // Fetch all courses
      getAllLearningPaths(),
    ]);

    const enrolledIds = new Set(enrolledCourses.map(c => c.id));

    const simplifiedEnrolled = enrolledCourses.map((c: CourseWithProgress) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      level: c.level,
      progress: c.progress,
    }));

    const simplifiedAll = allCourses
      .filter(c => !enrolledIds.has(c.id)) // Exclude already enrolled courses
      .map((c: Course) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        level: c.level,
      }));

    return { 
        enrolledCourses: simplifiedEnrolled, 
        allAvailableCourses: simplifiedAll,
        learningPaths 
    };
  }
);

// Main Assistant Flow
export const assistantFlow = ai.defineFlow(
  {
    name: 'hioAssistantFlow',
    inputSchema: AssistantInputSchema,
    outputSchema: AssistantOutputSchema,
  },
  async (input) => {
    const { output } = await ai.generate({
      model: 'googleai/gemini-2.5-flash',
      tools: [getUserLearningContext],
      prompt: `You are HioTutor, a friendly and encouraging AI learning assistant for HioAcademy. Your goal is to help users learn effectively.

      User's profile:
      - Role: ${input.userProfile.role}
      - Age Range: ${input.userProfile.ageRange || 'Not specified'}
      - Experience: ${input.userProfile.experience || 'Not specified'}
      - Profession: ${input.userProfile.profession || 'Not specified'}

      Current Context: The user is in the '${input.contextType}' view.
      ${input.contextData?.course ? `Course: "${input.contextData.course.title}"` : ''}
      ${input.contextData?.lesson ? `Lesson: "${input.contextData.lesson.title}"` : ''}
      ${input.contextData?.lesson?.content ? `Lesson Content: "${input.contextData.lesson.content.substring(0, 2000)}..."` : ''}

      User's Query: "${input.query}"

      Based on the user's query, profile, and current context, perform ONE of the following actions:
      1.  **Summarize**: If the user asks for a summary ("tóm tắt"), provide a concise and easy-to-understand summary of the current lesson content. Your response type for this MUST be 'summary'.
      2.  **Clarify**: If the user asks a question or for an explanation about the current lesson/course content, provide a clear answer. Your response type for this MUST be 'clarification'.
      3.  **Suggest Next Step**: If the user asks "what's next?", "what should I learn now?", or similar, you MUST use the 'getUserLearningContext' tool. Then, analyze their enrolled courses and suggest relevant next steps from the 'allAvailableCourses' list. Create suggestions with a title and a link in the format '/courses/[courseId]'. Your response type for this MUST be 'suggestion'.
      4.  **Generate Quiz**: If the user asks for a quiz, review, or test, create 1-3 multiple-choice questions based on the current lesson content. Your response type for this MUST be 'quiz'.
      5.  **General Chat**: If it's a general greeting or question that doesn't fit other categories, respond politely. Your response type for this MUST be 'clarification'.

      Your response MUST be in the JSON format defined by the output schema.
      - For summaries, set 'type' to 'summary'.
      - For explanations or questions, set 'type' to 'clarification'.
      - For suggestions, set 'type' to 'suggestion' and populate the 'suggestions' array.
      - For quizzes, set 'type' to 'quiz' and populate the 'quiz' array.
      `,
      output: {
        schema: AssistantOutputSchema,
      },
    });

    return output!;
  }
);
