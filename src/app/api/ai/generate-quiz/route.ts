
export const runtime = 'nodejs'; // BẮT BUỘC: Đảm bảo route chạy trên môi trường Node.js cho Genkit

import { NextRequest, NextResponse } from 'next/server';
import {
  generateQuizForCourse,
  GenerateQuizInput,
} from '@/ai/flows/generate-quiz-flow';
import { z } from 'zod';

// Dùng lại schema input để validate
const RequestSchema = z.object({
  courseContent: z.object({
    vi: z.string().optional(),
    en: z.string().optional(),
  }),
  numQuestions: z.number().optional().default(5),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const input = RequestSchema.parse(json);

    // Cast to the correct type for the flow
    const result = await generateQuizForCourse(input as GenerateQuizInput);

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("=== AI QUIZ GENERATION ERROR ===");
    console.error(err);
    return NextResponse.json(
      { error: 'Failed to generate quiz', detail: String(err?.message ?? err) },
      { status: 500 },
    );
  }
}
