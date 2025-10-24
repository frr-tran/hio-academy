'use server';
/**
 * @fileOverview The main AI assistant flow for HioTutor.
 * This flow orchestrates various learning assistance tasks based on user queries and context.
 *
 * - assistantFlow - The primary function that routes requests to the correct tool.
 * - AssistantInput - The Zod schema for the flow's input.
 * - AssistantOutput - The Zod schema for the flow's output.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import {
  getEnrolledCoursesWithProgress,
  getCourseById,
  getLessonProgressForCourse,
  Course,
  Module,
  CourseWithProgress,
} from '@/firebase/courses';
import { getAllLearningPaths, LearningPath } from '@/firebase/learning-paths';
import { recommendCourses } from './recommend-courses-flow';
import { slugify } from '@/lib/utils';
import { UserProfile } from '@/firebase/auth';

// Helper Schemas
const CourseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
});

const ModuleSchema = z.object({
  title: z.string(),
  type: z.enum(['text', 'videoUrl', 'videoUpload', 'file']),
  content: z.string().optional(),
});

// Input Schema for the Assistant
export const AssistantInputSchema = z.object({
  userId: z.string().describe('The UID of the user making the request.'),
  userProfile: z
    .object({
      role: z.string(),
      ageRange: z.string().optional(),
      experience: z.string().optional(),
      profession: z.string().optional(),
    })
    .describe('The profile of the user.'),
  query: z.string().describe('The natural language query from the user.'),
  contextType: z
    .enum(['dashboard', 'lesson', 'course'])
    .describe('The context from which the query is being made.'),
  contextData: z
    .object({
      course: CourseSchema.optional(),
      lesson: ModuleSchema.optional(),
    })
    .optional()
    .describe('The specific data related to the context, like course or lesson content.'),
});
export type AssistantInput = z.infer<typeof AssistantInputSchema>;

// Output Schema
const QuizQuestionSchema = z.object({
  question: z.string().describe('The quiz question.'),
  options: z.array(z.string()).describe('A list of possible answers.'),
  correctAnswer: z.string().describe('The correct answer from the options.'),
  explanation: z.string().describe('An explanation for why the answer is correct.'),
});

export const AssistantOutputSchema = z.object({
  type: z.enum(['summary', 'suggestion', 'quiz', 'clarification', 'error']),
  content: z.string().describe('The main text response from the assistant.'),
  quiz: z.array(QuizQuestionSchema).optional().describe('A list of quiz questions if applicable.'),
  suggestions: z.array(z.object({ title: z.string(), link: z.string() })).optional().describe('A list of suggested next steps or courses.'),
});
export type AssistantOutput = z.infer<typeof AssistantOutputSchema>;

// Tool to get user's learning context (enrolled courses, progress)
const getUserLearningContext = ai.defineTool(
  {
    name: 'getUserLearningContext',
    description: "Retrieves the user's enrolled courses, their progress, and available learning paths. Use this to understand what the user is currently learning and what they have completed.",
    inputSchema: z.object({ userId: z.string() }),
    outputSchema: z.object({
      enrolledCourses: z.array(CourseSchema),
      learningPaths: z.array(z.any()),
    }),
  },
  async ({ userId }) => {
    const [enrolledCourses, learningPaths] = await Promise.all([
      getEnrolledCoursesWithProgress(userId),
      getAllLearningPaths(),
    ]);

    const simplifiedCourses = enrolledCourses.map((c: CourseWithProgress) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      level: c.level,
      progress: c.progress,
    }));

    return { enrolledCourses: simplifiedCourses, learningPaths };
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
      1.  **Summarize/Clarify**: If the user asks for a summary, an explanation, or asks a question about the current lesson/course content, provide a concise and easy-to-understand response.
      2.  **Suggest Next Step**: If the user asks "what's next?", "what should I learn now?", or similar, use the 'getUserLearningContext' tool to see their progress and suggest a relevant next lesson or a new course.
      3.  **Generate Quiz**: If the user asks for a quiz, review, or test, create 1-3 multiple-choice questions based on the current lesson content.
      4.  **General Chat**: If it's a general greeting or question, respond politely.

      Your response MUST be in the JSON format defined by the output schema.
      - For summaries or clarifications, set 'type' to 'clarification'.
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
