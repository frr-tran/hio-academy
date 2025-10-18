'use server';
/**
 * @fileOverview A flow for recommending courses to users based on their enrolled courses.
 *
 * - recommendCourses - Recommends courses based on user's enrollment history.
 * - RecommendCoursesInput - The input type for the recommendCourses function.
 * - RecommendCoursesOutput - The return type for the recommendCourses function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const CourseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
});

export const RecommendCoursesInputSchema = z.object({
  enrolledCourses: z.array(CourseSchema).describe('List of courses the user is currently enrolled in.'),
  allCourses: z.array(CourseSchema).describe('List of all available courses to recommend from, excluding enrolled ones.'),
  count: z.number().optional().default(4).describe('The number of courses to recommend.'),
});
export type RecommendCoursesInput = z.infer<typeof RecommendCoursesInputSchema>;

export const RecommendCoursesOutputSchema = z.array(CourseSchema);
export type RecommendCoursesOutput = z.infer<typeof RecommendCoursesOutputSchema>;

export async function recommendCourses(input: RecommendCoursesInput): Promise<RecommendCoursesOutput> {
  return recommendCoursesFlow(input);
}

const prompt = ai.definePrompt({
  name: 'recommendCoursesPrompt',
  input: { schema: RecommendCoursesInputSchema },
  output: { schema: RecommendCoursesOutputSchema },
  prompt: `You are an expert course recommender for HioAcademy.
Your task is to analyze the user's enrolled courses and recommend a specified number of relevant courses from the list of all available courses.
The recommendations should be complementary to what the user is already learning or represent a logical next step in their learning journey.

User's Enrolled Courses:
{{{json enrolledCourses}}}

List of All Available Courses to Recommend From:
{{{json allCourses}}}

Number of courses to recommend: {{{count}}}

Please return a JSON array of {{{count}}} recommended courses. Do not include any courses that the user is already enrolled in.
`,
});

const recommendCoursesFlow = ai.defineFlow(
  {
    name: 'recommendCoursesFlow',
    inputSchema: RecommendCoursesInputSchema,
    outputSchema: RecommendCoursesOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
