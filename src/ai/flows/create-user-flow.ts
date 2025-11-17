'use server';
/**
 * @fileOverview A flow for admins to create new users without affecting their own session.
 *
 * - createUser - Creates a new user in Firebase Auth and stores their profile in Firestore.
 */

import { ai } from '@/ai/genkit';
import { createUserWithEmail_admin } from '@/firebase/server-functions';
import { CreateUserInput, CreateUserInputSchema, CreateUserOutput, CreateUserOutputSchema } from './create-user';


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
    const user = await createUserWithEmail_admin(name, email, password, role as any);
    console.log(`Successfully created user: ${user.uid}`);
    return {
        uid: user.uid,
        email: user.email ?? undefined,
        displayName: user.displayName ?? undefined,
    };
  }
);
