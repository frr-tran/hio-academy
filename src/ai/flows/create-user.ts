'use server';
/**
 * @fileOverview Schemas and types for the create user flow.
 *
 * - CreateUserInputSchema - Zod schema for the input of the createUser function.
 * - CreateUserInput - The input type for the createUser function.
 * - CreateUserOutputSchema - Zod schema for the output of the createUser function.
 * - CreateUserOutput - The return type for the createUser function.
 */

import { z } from 'zod';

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
