'use server';
/**
 * @fileOverview A flow for translating text from one language to another.
 *
 * - translateText - Translates text to a specified target language.
 */

import { ai } from '@/ai/genkit';
import { TranslateTextInput, TranslateTextInputSchema, TranslateTextOutput, TranslateTextOutputSchema } from './translate-text';


export async function translateText(input: TranslateTextInput): Promise<TranslateTextOutput> {
  return translateTextFlow(input);
}


const prompt = ai.definePrompt({
  name: 'translateTextPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: TranslateTextInputSchema },
  output: { schema: TranslateTextOutputSchema },
  prompt: `Translate the following text into {{targetLanguage}}.
Only return the translated text, with no additional commentary or explanations.

Text to translate:
---
{{{textToTranslate}}}
---
`,
});

const translateTextFlow = ai.defineFlow(
  {
    name: 'translateTextFlow',
    inputSchema: TranslateTextInputSchema,
    outputSchema: TranslateTextOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);
