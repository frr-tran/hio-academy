/**
 * @fileOverview Schemas and types for the main AI assistant flow.
 *
 * - AssistantInputSchema - Zod schema for the flow's input.
 * - AssistantInput - The Zod schema for the flow's input.
 * - AssistantOutputSchema - Zod schema for the flow's output.
 * - AssistantOutput - The Zod schema for the flow's output.
 */

import { z } from 'zod';

// Helper Schemas
export const CourseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
});

export const ModuleSchema = z.object({
  title: z.union([z.string(), z.object({ vi: z.string(), en: z.string() })]),
  type: z.enum(['text', 'videoUrl', 'videoUpload', 'file']),
  content: z.string().optional(),
  transcript: z.union([
    z.string(),
    z.object({ vi: z.string().optional(), en: z.string().optional() })
  ]).nullable().optional(),
});

const ChatHistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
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
  forcedIntent: z.enum(['summary', 'clarification', 'suggestion', 'quiz']).optional().describe('Bypass the intent classifier and force a specific intent.'),
  chatHistory: z.array(ChatHistoryItemSchema).optional().describe('The history of the conversation so far.'),
  language: z.enum(['vi', 'en']).default('vi').describe('The language for the response.'),
});
export type AssistantInput = z.infer<typeof AssistantInputSchema>;

// Output Schema
const QuizQuestionSchema = z.object({
  quizId: z.string().describe('A unique identifier for this quiz question.'),
  question: z.string().describe('The quiz question.'),
  options: z.array(z.string()).describe('A list of possible answers.'),
  correctAnswer: z.string().describe('The correct answer from the options.'),
  explanation: z.string().describe('An explanation for why the answer is correct.'),
});

const SuggestionSchema = z.object({
    title: z.string(),
    link: z.string().optional(),
    action: z.string().optional(), // e.g., 'summary', 'quiz'
});

export const AssistantOutputSchema = z.object({
  type: z.enum(['summary', 'suggestion', 'quiz', 'clarification', 'error']),
  content: z.string().describe('The main text response from the assistant.'),
  quiz: z.array(QuizQuestionSchema).optional().describe('A list of quiz questions if applicable.'),
  suggestions: z.array(SuggestionSchema).optional().describe('A list of suggested next steps or courses.'),
});
export type AssistantOutput = z.infer<typeof AssistantOutputSchema>;
