'use server';
/**
 * @fileOverview A flow for admins to create new users without affecting their own session.
 *
 * - createUser - Creates a new user in Firebase Auth and stores their profile in Firestore.
 */

import { ai } from '@/ai/genkit';
import { CreateUserInput, CreateUserInputSchema, CreateUserOutput, CreateUserOutputSchema } from './create-user';
import { createUserWithEmail_admin } from '@/firebase/server-functions';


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
    // This flow is temporarily mocked to prevent server errors due to credential issues.
    // To re-enable, replace this with the call to the admin user creation server function.
    // console.log(`[MOCKED] Attempting to create user: ${email} with role ${role}`);
    // throw new Error('EMAIL_EXISTS');
    return await createUserWithEmail_admin({ name, email, password, role });
  }
);
