
'use server';
/**
 * @fileOverview A flow for generating a course completion certificate.
 *
 * - generateCertificate - Generates certificate text using an AI model.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { GenerateCertificateInput, GenerateCertificateInputSchema, GenerateCertificateOutput, GenerateCertificateOutputSchema } from './generate-certificate';
import { translateText } from './translate-text-flow';


export async function generateCertificate(input: GenerateCertificateInput): Promise<GenerateCertificateOutput> {
  return generateCertificateFlow(input);
}

const certificateEnglishPrompt = ai.definePrompt({
  name: 'generateCertificateEnglishPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: GenerateCertificateInputSchema },
  output: { schema: z.string().nullable() },
  config: {
    safetySettings: [
      {
        category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
        threshold: 'BLOCK_NONE',
      },
      {
        category: 'HARM_CATEGORY_HARASSMENT',
        threshold: 'BLOCK_NONE',
      },
    ],
  },
  prompt: `You are an academic advisor at HioAcademy. Your role is to generate a brief, unique, and inspiring congratulatory message for a student who has completed a course.
The message MUST be in English.
The message should be about 2-3 sentences long. Acknowledge the course they completed and their hard work.

Student Name: {{{userName}}}
Course Title: {{{courseTitle}}}

Generate a new, distinct message. Only return the message text, no JSON or other formatting.`,
});


const generateCertificateFlow = ai.defineFlow(
  {
    name: 'generateCertificateFlow',
    inputSchema: GenerateCertificateInputSchema,
    outputSchema: GenerateCertificateOutputSchema,
  },
  async (input) => {
    // 1. Generate the English message
    const { output: englishMessage } = await certificateEnglishPrompt(input);

    if (!englishMessage) {
        throw new Error("Failed to generate the English certificate message.");
    }

    // 2. Translate the English message to Vietnamese
    const translationResult = await translateText({
        textToTranslate: englishMessage,
        targetLanguage: 'Vietnamese',
    });

    // 3. Combine and return the final object
    return {
      congratulatoryMessage: {
        en: englishMessage,
        vi: translationResult.translatedText,
      },
    };
  }
);
