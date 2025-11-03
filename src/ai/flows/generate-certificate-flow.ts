'use server';
/**
 * @fileOverview A flow for generating a course completion certificate.
 *
 * - generateCertificate - Generates certificate text using an AI model.
 */

import { ai } from '@/ai/genkit';
import { GenerateCertificateInput, GenerateCertificateInputSchema, GenerateCertificateOutput, GenerateCertificateOutputSchema } from './generate-certificate';


export async function generateCertificate(input: GenerateCertificateInput): Promise<GenerateCertificateOutput> {
  return generateCertificateFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateCertificatePrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: GenerateCertificateInputSchema },
  output: { schema: GenerateCertificateOutputSchema },
  prompt: `You are an academic advisor at HioAcademy. Your role is to generate a brief, unique, and inspiring congratulatory message for a student who has completed a course.

The message should be about 2-3 sentences long. Acknowledge the course they completed and their hard work.
You MUST generate two versions of the message: one in English (en) and one in Vietnamese (vi).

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
