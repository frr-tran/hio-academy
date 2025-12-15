
import 'server-only';
/**
 * @fileOverview A flow to generate a quiz from course content.
 *
 * - generateQuizForCourse - A function that creates a set of quiz questions based on text content.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { translateText } from './translate-text-flow';

const BilingualStringSchema = z.object({
    vi: z.string(),
    en: z.string(),
});

const QuizQuestionSchema = z.object({
  question: BilingualStringSchema.describe("The multiple-choice question text in both Vietnamese and English."),
  options: z.array(BilingualStringSchema).describe("An array of at least 3-4 possible answers in both languages."),
  correctAnswer: z.number().describe("The 0-based index of the correct answer in the options array."),
  explanation: BilingualStringSchema.describe("A brief explanation of why the correct answer is right, in both languages."),
});

const GenerateQuizInputSchema = z.object({
  courseContent: z.object({
    vi: z.string().optional(),
    en: z.string().optional(),
  }).describe('The full text content of the course, structured by language.'),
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
    const { output: vietnameseOutput } = await prompt(input);

    if (!vietnameseOutput || !vietnameseOutput.questions || vietnameseOutput.questions.length === 0) {
        throw new Error("AI failed to generate quiz questions in the expected format.");
    }
    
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
            };
        })
    );

    return { questions: translatedQuestions };
  }
);


export async function generateQuizForCourse(input: GenerateQuizInput): Promise<GenerateQuizOutput> {
  return generateQuizFlow(input);
}
