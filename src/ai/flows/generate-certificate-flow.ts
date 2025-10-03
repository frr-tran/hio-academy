'use server';
/**
 * @fileOverview A flow for generating a course completion certificate.
 *
 * - generateCertificate - Generates certificate text using an AI model.
 * - GenerateCertificateInput - The input type for the generateCertificate function.
 * - GenerateCertificateOutput - The return type for the generateCertificate function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

export const GenerateCertificateInputSchema = z.object({
  courseTitle: z.string().describe('The title of the course completed.'),
  userName: z.string().describe('The name of the user who completed the course.'),
});
export type GenerateCertificateInput = z.infer<typeof GenerateCertificateInputSchema>;

export const GenerateCertificateOutputSchema = z.object({
  congratulatoryMessage: z.string().describe('A unique, encouraging, and congratulatory message for the certificate.'),
});
export type GenerateCertificateOutput = z.infer<typeof GenerateCertificateOutputSchema>;

export async function generateCertificate(input: GenerateCertificateInput): Promise<GenerateCertificateOutput> {
  return generateCertificateFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateCertificatePrompt',
  input: { schema: GenerateCertificateInputSchema },
  output: { schema: GenerateCertificateOutputSchema },
  prompt: `You are an academic advisor at HioAcademy. Your role is to generate a brief, unique, and inspiring congratulatory message for a student who has completed a course.

The message should be about 2-3 sentences long. Acknowledge the course they completed and their hard work.

Student Name: {{{userName}}}
Course Title: {{{courseTitle}}}

Generate a new, distinct message for each certificate.`,
});

const generateCertificateFlow = ai.defineFlow(
  {
    name: 'generateCertificateFlow',
    inputSchema: GenerateCertificateInputSchema,
    outputSchema: GenerateCertificateOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
