'use server';

/**
 * @fileOverview Allows admins to search users using natural language queries and AI assistance to filter and order results.
 *
 * - adminAssistedUserSearch - A function that handles the user search process with AI assistance.
 * - AdminAssistedUserSearchInput - The input type for the adminAssistedUserSearch function.
 * - AdminAssistedUserSearchOutput - The return type for the adminAssistedUserSearch function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const AdminAssistedUserSearchInputSchema = z.object({
  query: z.string().describe('The natural language query to search users.'),
  userProfiles: z.array(z.record(z.any())).describe('The array of user profiles to search through.'),
});
export type AdminAssistedUserSearchInput = z.infer<typeof AdminAssistedUserSearchInputSchema>;

const AdminAssistedUserSearchOutputSchema = z.array(z.record(z.any())).describe('The filtered and ordered user profiles based on the query.');
export type AdminAssistedUserSearchOutput = z.infer<typeof AdminAssistedUserSearchOutputSchema>;

export async function adminAssistedUserSearch(input: AdminAssistedUserSearchInput): Promise<AdminAssistedUserSearchOutput> {
  return adminAssistedUserSearchFlow(input);
}

const prompt = ai.definePrompt({
  name: 'adminAssistedUserSearchPrompt',
  input: {schema: AdminAssistedUserSearchInputSchema},
  output: {schema: AdminAssistedUserSearchOutputSchema},
  prompt: `You are an expert user profile search assistant for HioAcademy, enhanced with AI capabilities.

You will take a natural language query from an admin and an array of user profiles, and return a filtered and ordered array of user profiles that best match the query.

Query: {{{query}}}
User Profiles: {{{userProfiles}}}

Return the user profiles as a JSON array.
`,
});

const adminAssistedUserSearchFlow = ai.defineFlow(
  {
    name: 'adminAssistedUserSearchFlow',
    inputSchema: AdminAssistedUserSearchInputSchema,
    outputSchema: AdminAssistedUserSearchOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
