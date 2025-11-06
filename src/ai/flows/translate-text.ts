/**
 * @fileOverview Schemas and types for the text translation flow.
 *
 * - TranslateTextInputSchema - Zod schema for the input of the translateText function.
 * - TranslateTextInput - The input type for the translateText function.
 * - TranslateTextOutputSchema - Zod schema for the output of the translateText function.
 * - TranslateTextOutput - The return type for the translateText function.
 */

import { z } from 'zod';

export const TranslateTextInputSchema = z.object({
  textToTranslate: z.string().describe('The text content to be translated.'),
  targetLanguage: z.string().describe('The target language for the translation (e.g., "English", "Vietnamese").'),
});
export type TranslateTextInput = z.infer<typeof TranslateTextInputSchema>;

export const TranslateTextOutputSchema = z.object({
  translatedText: z.string().describe('The translated text.'),
});
export type TranslateTextOutput = z.infer<typeof TranslateTextOutputSchema>;
