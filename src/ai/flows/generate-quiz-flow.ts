
import 'server-only';
/**
 * @fileOverview A flow to generate a quiz from course content.
 *
 * - generateQuizForCourse - A function that creates a set of quiz questions based on text content.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const QuizQuestionSchema = z.object({
  question: z.string().describe("The multiple-choice question text."),
  options: z.array(z.string()).describe("An array of at least 3-4 possible answers."),
  correctAnswer: z.number().describe("The 0-based index of the correct answer in the options array."),
  explanation: z.string().describe("A brief explanation of why the correct answer is right."),
});

const BilingualContentSchema = z.object({
    vi: z.string().optional(),
    en: z.string().optional(),
});

export const GenerateQuizInputSchema = z.object({
  courseContent: BilingualContentSchema.describe('The full text content of the course, structured by language.'),
  numQuestions: z.number().optional().default(5).describe('The desired number of questions to generate.'),
});
export type GenerateQuizInput = z.infer<typeof GenerateQuizInputSchema>;


const GenerateQuizOutputSchema = z.object({
    questions: z.array(QuizQuestionSchema)
});
export type GenerateQuizOutput = z.infer<typeof GenerateQuizOutputSchema>;


const prompt = ai.definePrompt({
  name: 'generateQuizPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: GenerateQuizInputSchema },
  output: { schema: GenerateQuizOutputSchema },
  prompt: `You are an expert educator and curriculum designer for HioAcademy, specializing in the caregiving profession.

TASK:
Your task is to create a multiple-choice quiz based on the provided course content. The quiz should effectively test the learner's understanding of the key concepts.
The primary language for the questions should be Vietnamese, using the provided Vietnamese content. Use the English content as a reference if needed.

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
    const { output } = await prompt(input);
    
    console.log('generateQuizFlow - raw output:', JSON.stringify(output, null, 2));

    if (!output || !output.questions || output.questions.length === 0) {
        throw new Error("AI failed to generate quiz questions in the expected format.");
    }

    return output;
  }
);


export async function generateQuizForCourse(input: GenerateQuizInput): Promise<GenerateQuizOutput> {
  return generateQuizFlow(input);
}

