
'use server';
/**
 * @fileOverview A flow to generate form fields from course content.
 *
 * - generateFormFieldsForCourse - A function that creates a set of form fields based on text content.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { translateText } from './translate-text-flow';
import { v4 as uuidv4 } from 'uuid';


const bilingualSchema = z.object({
    vi: z.string().optional(),
    en: z.string().optional(),
}).refine(data => data.vi || data.en, {
    message: "Phải có ít nhất một ngôn ngữ được điền.",
    path: ["vi"],
});

const optionSchema = z.object({
  id: z.string(),
  text: bilingualSchema,
});

const formFieldSchema = z.object({
    id: z.string(),
    label: bilingualSchema.describe("The label for the form field in both Vietnamese and English."),
    type: z.enum(['text', 'textarea', 'file', 'date', 'tel', 'email', 'radio']).describe("The type of the form field."),
    required: z.boolean().default(true).describe("Whether the field is required."),
    options: z.array(optionSchema).optional().describe("An array of options for 'radio' type fields, in both languages."),
});

const GenerateFieldsInputSchema = z.object({
  courseContent: z.object({
    vi: z.string().optional(),
    en: z.string().optional(),
  }).describe('The full text content of the course, structured by language.'),
  numFields: z.number().optional().default(5).describe('The desired number of fields to generate.'),
  questionTypes: z.enum(['mixed', 'selection']).optional().default('mixed').describe('The types of questions to generate.'),
});
export type GenerateFieldsInput = z.infer<typeof GenerateFieldsInputSchema>;

const GenerateFieldsOutputSchema = z.object({
    fields: z.array(formFieldSchema)
});
export type GenerateFieldsOutput = z.infer<typeof GenerateFieldsOutputSchema>;

// Schema for the initial, single-language generation step
const VietnameseFieldSchema = z.object({
    label: z.string(),
    type: z.enum(['text', 'textarea', 'file', 'date', 'tel', 'email', 'radio']),
    required: z.boolean().default(true),
    options: z.array(z.string()).optional(),
});

const VietnameseOutputSchema = z.object({
    fields: z.array(VietnameseFieldSchema),
});


const mixedPrompt = ai.definePrompt({
  name: 'generateMixedFormFieldsPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: GenerateFieldsInputSchema },
  output: { schema: VietnameseOutputSchema },
  prompt: `You are an expert educator and form designer for HioAcademy.

TASK:
Based on the provided course content about caregiving, generate a list of {{{numFields}}} relevant submission fields for a student to complete. The fields should test the learner's understanding or require them to submit practical work. The primary language for the labels MUST BE VIETNAMESE.

FIELD TYPE CONSTRAINTS:
- Field types should be one of: 'text' (for short answers), 'textarea' (for long answers), 'file' (for uploads like documents or images), 'date', 'tel', 'email', 'radio' (for single-choice questions).
- For 'radio' type, provide at least 2-3 options.

- The field labels should be clear, concise, and relevant.
- Ensure the output is a valid JSON object matching the requested schema.

COURSE CONTENT TO ANALYZE:
---
VIETNAMESE CONTENT:
{{{courseContent.vi}}}
---
ENGLISH CONTENT (for reference):
{{{courseContent.en}}}
---
`,
});

const selectionOnlyPrompt = ai.definePrompt({
  name: 'generateSelectionOnlyFormFieldsPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: GenerateFieldsInputSchema },
  output: { schema: VietnameseOutputSchema },
  prompt: `You are an expert educator and form designer for HioAcademy.

TASK:
Based on the provided course content about caregiving, generate a list of {{{numFields}}} relevant multiple-choice questions for a student to complete. The primary language for the labels and options MUST BE VIETNAMESE.

FIELD TYPE CONSTRAINTS:
- You MUST ONLY generate fields of type 'radio'.
- Each 'radio' field MUST have between 2 and 4 options.

- The field labels should be clear, concise, and relevant questions.
- Ensure the output is a valid JSON object matching the requested schema.

COURSE CONTENT TO ANALYZE:
---
VIETNAMESE CONTENT:
{{{courseContent.vi}}}
---
ENGLISH CONTENT (for reference):
{{{courseContent.en}}}
---
`,
});

export const generateFormFieldsForCourse = ai.defineFlow(
  {
    name: 'generateFormFieldsFlow',
    inputSchema: z.object({
        ...GenerateFieldsInputSchema.shape,
        onDebug: z.function().args(z.string(), z.any().optional()).returns(z.void()).optional(),
    }),
    outputSchema: GenerateFieldsOutputSchema,
  },
  async (input) => {
    const { onDebug, questionTypes } = input;
    
    onDebug?.("[AI FLOW] Starting Vietnamese field generation.");

    // Choose the prompt based on the user's selection
    const activePrompt = questionTypes === 'selection' ? selectionOnlyPrompt : mixedPrompt;
    onDebug?.(`[AI FLOW] Using prompt: ${questionTypes === 'selection' ? 'selectionOnly' : 'mixed'}`);

    const { output: vietnameseOutput } = await activePrompt(input);

    if (!vietnameseOutput || !vietnameseOutput.fields || vietnameseOutput.fields.length === 0) {
        onDebug?.("[AI FLOW] AI failed to generate VI fields in the expected format.");
        throw new Error("AI failed to generate fields in the expected format.");
    }
    onDebug?.(`[AI FLOW] Generated ${vietnameseOutput.fields.length} VI fields. Now translating.`);
    
    const translatedFields: z.infer<typeof formFieldSchema>[] = await Promise.all(
        vietnameseOutput.fields.map(async (field) => {
            const labelEn = await translateText({ textToTranslate: field.label, targetLanguage: 'English' }).then(r => r.translatedText);
            const optionsEn = field.options ? await Promise.all(
                field.options.map(opt => translateText({ textToTranslate: opt, targetLanguage: 'English' }).then(r => r.translatedText))
            ) : undefined;

            return {
                id: uuidv4(), // Generate ID here
                label: { vi: field.label, en: labelEn },
                type: field.type,
                required: field.required,
                options: field.options && optionsEn ? field.options.map((optVi, index) => ({
                    id: uuidv4(), // Generate ID for option
                    text: { vi: optVi, en: optionsEn[index] },
                })) : undefined,
            };
        })
    );
    onDebug?.("[AI FLOW] Translation complete.");
    return { fields: translatedFields };
  }
);
