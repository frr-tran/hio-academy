
import 'server-only';
/**
 * @fileOverview A flow to generate a quiz from course content.
 *
 * - generateQuizForCourse - A function that creates a set of quiz questions based on text content.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { translateText } from './translate-text-flow';
import { getCourseById } from '@/firebase/server-functions'; // Use the server-side function
import type { Module } from '@/firebase/courses';

const bilingualSchema = z.object({
    vi: z.string(),
    en: z.string(),
});

const QuizQuestionSchema = z.object({
  question: z.object({ vi: z.string(), en: z.string() }).describe("The multiple-choice question text in both Vietnamese and English."),
  options: z.array(z.object({ vi: z.string(), en: z.string() })).describe("An array of at least 3-4 possible answers in both languages."),
  correctAnswer: z.number().describe("The 0-based index of the correct answer in the options array."),
  explanation: z.object({ vi: z.string(), en: z.string() }).describe("A brief explanation of why the correct answer is right, in both languages."),
  type: z.literal('single-choice').default('single-choice'),
  hasCorrectAnswer: z.literal(true).default(true),
});

const GenerateQuizInputSchema = z.object({
  courseContent: z.object({
    vi: z.string().optional(),
    en: z.string().optional(),
  }).describe('The full text content of the course, structured by language.').optional(),
  courseId: z.string().optional().describe('The ID of the course to generate the quiz from.'),
  numQuestions: z.number().optional().default(5).describe('The desired number of questions to generate.'),
});
export type GenerateQuizInput = z.infer<typeof GenerateQuizInputSchema>;


const GenerateQuizOutputSchema = z.object({
    questions: z.array(QuizQuestionSchema)
});
export type GenerateQuizOutput = z.infer<typeof GenerateQuizOutputSchema>;


// Schema for the initial, single-language generation step
const VietnameseQuizQuestionSchema = z.object({
    question: z.string(),
    options: z.array(z.string()),
    correctAnswer: z.number(),
    explanation: z.string(),
});

const VietnameseQuizOutputSchema = z.object({
    questions: z.array(VietnameseQuizQuestionSchema),
});


const prompt = ai.definePrompt({
  name: 'generateQuizPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: GenerateQuizInputSchema },
  output: { schema: VietnameseQuizOutputSchema },
  prompt: `You are an expert educator and curriculum designer for HioAcademy, specializing in the caregiving profession.

TASK:
Your task is to create a multiple-choice quiz based on the provided course content. The quiz should effectively test the learner's understanding of the key concepts.
The primary language for the questions MUST BE VIETNAMESE, using the provided Vietnamese content.

- Generate exactly {{{numQuestions}}} questions.
- For each question, provide at least 3-4 distinct options.
- The questions should be clear, concise, and relevant to the most important points in the material.
- For each question, you MUST provide an explanation in Vietnamese for why the correct answer is right.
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

const generateQuizFlow = ai.defineFlow(
  {
    name: 'generateQuizFlow',
    inputSchema: GenerateQuizInputSchema,
    outputSchema: GenerateQuizOutputSchema,
  },
  async (input) => {
    // Step 1: Generate the quiz in Vietnamese
    console.log("[AI FLOW] Starting Vietnamese quiz generation.");
    const { output: vietnameseOutput } = await prompt(input);

    if (!vietnameseOutput || !vietnameseOutput.questions || vietnameseOutput.questions.length === 0) {
        console.error("[AI FLOW] AI failed to generate VI quiz questions in the expected format.");
        throw new Error("AI failed to generate quiz questions in the expected format.");
    }
    console.log(`[AI FLOW] Generated ${vietnameseOutput.questions.length} VI questions. Now translating.`);
    
    // Step 2: Translate each question, its options, and explanation to English
    const translatedQuestions: z.infer<typeof QuizQuestionSchema>[] = await Promise.all(
        vietnameseOutput.questions.map(async (q) => {
            const [questionEn, explanationEn, ...optionsEn] = await Promise.all([
                translateText({ textToTranslate: q.question, targetLanguage: 'English' }).then(r => r.translatedText),
                translateText({ textToTranslate: q.explanation, targetLanguage: 'English' }).then(r => r.translatedText),
                ...q.options.map(opt => translateText({ textToTranslate: opt, targetLanguage: 'English' }).then(r => r.translatedText))
            ]);

            return {
                question: { vi: q.question, en: questionEn },
                options: q.options.map((optVi, index) => ({
                    vi: optVi,
                    en: optionsEn[index],
                })),
                correctAnswer: q.correctAnswer,
                explanation: { vi: q.explanation, en: explanationEn },
                type: 'single-choice',
                hasCorrectAnswer: true,
            };
        })
    );
    console.log("[AI FLOW] Translation complete.");
    return { questions: translatedQuestions };
  }
);


const getCourseContentFromId = async (courseId: string): Promise<{ vi: string, en: string }> => {
    console.log(`[AI FLOW] Calling getCourseById for ID: ${courseId}`);
    const course = await getCourseById(courseId); // Using the server-side function
    if (!course) {
        console.error(`[AI FLOW] Course with ID ${courseId} not found by server-function.`);
        throw new Error(`Course with ID ${courseId} not found.`);
    }
    console.log(`[AI FLOW] Course found: ${course.title}`);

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
    course.modules.forEach((module: Module) => {
        const moduleTitle = getBilingualDefault(module.title);
        let moduleContent = { vi: '', en: '' };

        if (module.transcript) {
            moduleContent = getBilingualDefault(module.transcript);
        } else if (module.type === 'text' && module.content) {
            moduleContent = getBilingualDefault(module.content);
        }

        if (moduleContent.vi) content.vi += `Tiêu đề bài học: ${moduleTitle.vi}\nNội dung:\n${moduleContent.vi}\n\n---\n\n`;
        if (moduleContent.en) content.en += `Lesson Title: ${moduleTitle.en}\nContent:\n${moduleContent.en}\n\n---\n\n`;
    });
    console.log(`[AI FLOW] Extracted content. VI length: ${content.vi.length}, EN length: ${content.en.length}`);
    return content;
}


export async function generateQuizForCourse(input: GenerateQuizInput): Promise<GenerateQuizOutput> {
  console.log('[AI FLOW] generateQuizForCourse invoked with:', input);
  let finalInput = { ...input };

  if (input.courseId && !input.courseContent) {
      console.log('[AI FLOW] courseId provided, attempting to fetch course content...');
      const courseContent = await getCourseContentFromId(input.courseId);
      console.log('[AI FLOW] Finished fetching course content.');
      finalInput.courseContent = courseContent;
  }
  
  if (!finalInput.courseContent || (!finalInput.courseContent.vi && !finalInput.courseContent.en)) {
    console.error('[AI FLOW] No course content available to generate quiz.');
    throw new Error('Course content or courseId must be provided, and content must not be empty.');
  }

  console.log('[AI FLOW] Calling the main generateQuizFlow...');
  return generateQuizFlow(finalInput);
}
