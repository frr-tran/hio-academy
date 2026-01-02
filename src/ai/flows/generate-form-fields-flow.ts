
'use server';
/**
 * @fileOverview A flow to generate form fields from course content.
 *
 * - generateFormFieldsForCourse - A function that creates a set of form fields based on text content.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { getCourseById } from '@/firebase/server-functions';
import type { Module } from '@/firebase/courses';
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
    type: z.enum(['text', 'textarea', 'file', 'video', 'date', 'tel', 'email', 'radio']).describe("The type of the form field."),
    required: z.boolean().default(true).describe("Whether the field is required."),
    options: z.array(optionSchema).optional().describe("An array of options for 'radio' type fields, in both languages."),
});

const GenerateFieldsInputSchema = z.object({
  courseContent: z.object({
    vi: z.string().optional(),
    en: z.string().optional(),
  }).describe('The full text content of the course, structured by language.'),
  numFields: z.number().optional().default(5).describe('The desired number of fields to generate.'),
});
export type GenerateFieldsInput = z.infer<typeof GenerateFieldsInputSchema>;

const GenerateFieldsOutputSchema = z.object({
    fields: z.array(formFieldSchema)
});
export type GenerateFieldsOutput = z.infer<typeof GenerateFieldsOutputSchema>;

// Schema for the initial, single-language generation step
const VietnameseFieldSchema = z.object({
    label: z.string(),
    type: z.enum(['text', 'textarea', 'file', 'video', 'date', 'tel', 'email', 'radio']),
    required: z.boolean().default(true),
    options: z.array(z.string()).optional(),
});

const VietnameseOutputSchema = z.object({
    fields: z.array(VietnameseFieldSchema),
});


const prompt = ai.definePrompt({
  name: 'generateFormFieldsPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: GenerateFieldsInputSchema },
  output: { schema: VietnameseOutputSchema },
  prompt: `You are an expert educator and form designer for HioAcademy.

TASK:
Based on the provided course content about caregiving, generate a list of {{{numFields}}} relevant submission fields for a student to complete. The fields should test the learner's understanding or require them to submit practical work. The primary language for the labels MUST BE VIETNAMESE.

- Field types should be one of: 'text' (for short answers), 'textarea' (for long answers), 'file' (for uploads like documents or images), 'video', 'date', 'tel', 'email', 'radio' (for single-choice questions).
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

const generateFieldsFlow = ai.defineFlow(
  {
    name: 'generateFormFieldsFlow',
    inputSchema: z.object({
        ...GenerateFieldsInputSchema.shape,
        onDebug: z.function().args(z.string(), z.any().optional()).returns(z.void()).optional(),
    }),
    outputSchema: GenerateFieldsOutputSchema,
  },
  async (input) => {
    const { onDebug } = input;
    onDebug?.("[AI FLOW] Starting Vietnamese field generation.");
    const { output: vietnameseOutput } = await prompt(input);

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


const getCourseContentFromId = async (courseId: string, onDebug?: (message: string, data?: any) => void): Promise<{ vi: string, en: string }> => {
    onDebug?.(`[AI FLOW] Calling getCourseById for ID: ${courseId}`);
    const course = await getCourseById(courseId);

    onDebug?.('[AI FLOW] getCourseById response:', course ? { id: course.id, title: course.title, modulesCount: course.modules?.length } : 'null');
    
    if (!course) {
        onDebug?.(`[AI FLOW] Course with ID ${courseId} not found by server-function.`);
        throw new Error(`Course with ID ${courseId} not found.`);
    }

    onDebug?.(`[AI FLOW] Course found. Title: ${(course.title as any)?.vi || course.title}`);

    const getBilingualDefault = (field: any): { vi: string, en: string } => {
        if (typeof field === 'object' && field !== null) {
            return { vi: field.vi || '', en: field.en || '' };
        }
        if (typeof field === 'string') {
            return { vi: field, en: field };
        }
        return { vi: '', en: '' };
    }

    const content = { vi: '', en: '' };
    (course.modules || []).forEach((module: Module) => {
        const moduleTitle = getBilingualDefault(module.title);
        let moduleContent = { vi: '', en: '' };

        if (module.transcript) {
            moduleContent = getBilingualDefault(module.transcript);
        } else if (module.type === 'text' && module.content) {
            // Ensure content is treated as bilingual even if it's a plain string
            moduleContent = getBilingualDefault(module.content);
        }

        if (moduleContent.vi) content.vi += `Tiêu đề bài học: ${moduleTitle.vi}\nNội dung:\n${moduleContent.vi}\n\n---\n\n`;
        if (moduleContent.en) content.en += `Lesson Title: ${moduleTitle.en}\nContent:\n${moduleContent.en}\n\n---\n\n`;
    });
    onDebug?.(`[AI FLOW] Extracted content.`, { viLength: content.vi.length, enLength: content.en.length });
    return content;
}

interface GenerateFieldsForCourseInput {
    courseId?: string;
    numFields?: number;
    onDebug?: (message: string, data?: any) => void;
}
export async function generateFormFieldsForCourse({ courseId, numFields, onDebug }: GenerateFieldsForCourseInput): Promise<GenerateFieldsOutput> {
  onDebug?.('[AI FLOW] generateFormFieldsForCourse invoked with:', { courseId, numFields });
  
  if (!courseId) {
    onDebug?.('[AI FLOW] No courseId provided.');
    throw new Error('Course ID must be provided.');
  }

  onDebug?.('[AI FLOW] courseId provided, attempting to fetch course content...');
  const courseContent = await getCourseContentFromId(courseId, onDebug);
  onDebug?.('[AI FLOW] Finished fetching course content.');
  
  if (!courseContent.vi && !courseContent.en) {
    onDebug?.('[AI FLOW] No course content available to generate fields.');
    throw new Error('Course content is empty.');
  }

  const finalInput = { courseContent, numFields: numFields || 5, onDebug };

  onDebug?.('[AI FLOW] Calling the main generateFieldsFlow...');
  return generateFieldsFlow(finalInput);
}
