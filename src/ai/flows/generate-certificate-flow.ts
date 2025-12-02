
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
    let englishMessage: string | null = null;
    
    try {
        const { output } = await certificateEnglishPrompt(input);
        englishMessage = output;
    } catch (e) {
        console.warn("AI prompt for certificate failed, using fallback.", e);
        // Do nothing, englishMessage is already null
    }

    const fallbackEnglish = `Congratulations on your outstanding achievement and dedication. Your hard work has paid off, and we wish you the best in your future endeavors.`;
    const fallbackVietnamese = `Chúc mừng thành tích và sự cống hiến xuất sắc của bạn. Sự chăm chỉ của bạn đã được đền đáp, và chúng tôi chúc bạn những điều tốt đẹp nhất trong những nỗ lực trong tương lai.`;

    if (!englishMessage) {
        return {
          congratulatoryMessage: {
            en: fallbackEnglish,
            vi: fallbackVietnamese,
          },
        };
    }

    // 2. Translate the English message to Vietnamese
    let vietnameseMessage = fallbackVietnamese;
    try {
        const translationResult = await translateText({
            textToTranslate: englishMessage,
            targetLanguage: 'Vietnamese',
        });
        vietnameseMessage = translationResult.translatedText;
    } catch(e) {
        console.warn("AI translation for certificate failed, using fallback.", e);
        // Use fallback vietnameseMessage
    }


    // 3. Combine and return the final object
    return {
      congratulatoryMessage: {
        en: englishMessage,
        vi: vietnameseMessage,
      },
    };
  }
);

    