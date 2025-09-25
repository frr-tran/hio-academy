'use server';

/**
 * @fileOverview Allows admins to search users using natural language queries.
 *
 * - adminUserSearch - A function that handles the user search process.
 * - AdminUserSearchInput - The input type for the adminUserSearch function.
 * - AdminUserSearchOutput - The return type for the adminUserSearch function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const UserProfileSchema = z.object({
  uid: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(['user', 'admin', 'teacher']),
  createdAt: z.string().describe("The creation date in ISO 8601 format"),
});

const AdminUserSearchInputSchema = z.object({
  query: z.string().describe('The natural language query to search users.'),
  userProfiles: z.array(UserProfileSchema).describe('The array of user profiles to search through.'),
});
export type AdminUserSearchInput = z.infer<typeof AdminUserSearchInputSchema>;

const AdminUserSearchOutputSchema = z.array(UserProfileSchema).describe('The filtered and ordered user profiles based on the query.');
export type AdminUserSearchOutput = z.infer<typeof AdminUserSearchOutputSchema>;

export async function adminUserSearch(input: AdminUserSearchInput): Promise<AdminUserSearchOutput> {
  return adminUserSearchFlow(input);
}

const prompt = ai.definePrompt({
  name: 'adminUserSearchPrompt',
  input: {schema: AdminUserSearchInputSchema},
  output: {schema: AdminUserSearchOutputSchema},
  prompt: `You are an expert user profile search assistant for HioAcademy.

You will take a natural language query from an admin and an array of user profiles, and return a filtered and ordered array of user profiles that best match the query.

Query: {{{query}}}
User Profiles: {{{json userProfiles}}}

Return the user profiles as a JSON array.
`,
});

const adminUserSearchFlow = ai.defineFlow(
  {
    name: 'adminUserSearchFlow',
    inputSchema: AdminUserSearchInputSchema,
    outputSchema: AdminUserSearchOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
