'use server';
/**
 * @fileOverview A flow for admins to create new users without affecting their own session.
 *
 * - createUser - Creates a new user in Firebase Auth and stores their profile in Firestore.
 * - CreateUserInput - The input type for the createUser function.
 * - CreateUserOutput - The return type for the createUser function.
 */

import { ai } from '@/ai/genkit';
import { signUpWithEmail } from '@/lib/firebase/auth';
import { z } from 'genkit';

export const CreateUserInputSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['user', 'admin']),
});
export type CreateUserInput = z.infer<typeof CreateUserInputSchema>;

export const CreateUserOutputSchema = z.object({
  uid: z.string(),
  email: z.string().optional(),
  displayName: z.string().optional().nullable(),
});
export type CreateUserOutput = z.infer<typeof CreateUserOutputSchema>;


export async function createUser(input: CreateUserInput): Promise<CreateUserOutput> {
    return createUserFlow(input);
}


const createUserFlow = ai.defineFlow(
  {
    name: 'createUserFlow',
    inputSchema: CreateUserInputSchema,
    outputSchema: CreateUserOutputSchema,
  },
  async ({ name, email, password, role }) => {
    console.log(`Attempting to create user: ${email} with role ${role}`);
    const user = await signUpWithEmail(name, email, password, role);
    console.log(`Successfully created user: ${user.uid}`);
    return user;
  }
);
