'use server';
/**
 * @fileOverview A flow for recommending courses to users based on their enrolled courses.
 *
 * - recommendCourses - Recommends courses based on user's enrollment history.
 */

import { ai } from '@/ai/genkit';
import { RecommendCoursesInput, RecommendCoursesInputSchema, RecommendCoursesOutput, RecommendCoursesOutputSchema } from './recommend-courses';

export async function recommendCourses(input: RecommendCoursesInput): Promise<RecommendCoursesOutput> {
  return recommendCoursesFlow(input);
}

const prompt = ai.definePrompt({
  name: 'recommendCoursesPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: RecommendCoursesInputSchema },
  output: { schema: RecommendCoursesOutputSchema },
  prompt: `You are an expert course recommender for HioAcademy.
Your task is to analyze the user's enrolled courses and recommend a specified number of relevant courses from the list of all available courses.
The recommendations should be complementary to what the user is already learning or represent a logical next step in their learning journey.

If the list of enrolled courses is empty, recommend courses that are suitable for absolute beginners from the list of all available courses.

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
    try {
      const { output } = await prompt(input);
      return output || [];
    } catch (error) {
      console.error('Error in recommendCoursesFlow, returning empty array:', error);
      // Return an empty array on error to allow graceful fallback in the UI
      return [];
    }
  }
);
