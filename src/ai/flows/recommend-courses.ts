/**
 * @fileOverview Schemas and types for the course recommendation flow.
 *
 * - RecommendCoursesInputSchema - Zod schema for the input of the recommendCourses function.
 * - RecommendCoursesInput - The input type for the recommendCourses function.
 * - RecommendCoursesOutputSchema - Zod schema for the output of the recommendCourses function.
 * - RecommendCoursesOutput - The return type for the recommendCourses function.
 */

import { z } from 'zod';

const CourseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
});

export const RecommendCoursesInputSchema = z.object({
  enrolledCourses: z.array(CourseSchema).describe("List of courses the user is currently enrolled in."),
  allCourses: z.array(CourseSchema).describe("List of all available courses to recommend from, excluding enrolled ones."),
  count: z.number().optional().default(4).describe("The number of courses to recommend."),
});
export type RecommendCoursesInput = z.infer<typeof RecommendCoursesInputSchema>;

export const RecommendCoursesOutputSchema = z.array(CourseSchema);
export type RecommendCoursesOutput = z.infer<typeof RecommendCoursesOutputSchema>;
