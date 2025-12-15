
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import {
  GenerateQuizInput,
} from "@/ai/flows/generate-quiz-flow";
import { generateQuizForCourse } from "@/ai/flows/generate-quiz-flow";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as GenerateQuizInput;

    console.log("[AI QUIZ] Incoming body:", JSON.stringify(body).slice(0, 500));

    // Validate input đơn giản (tránh bị null toàn bộ)
    if (!body.courseContent || (!body.courseContent.vi && !body.courseContent.en)) {
      console.error("[AI QUIZ] Missing courseContent");
      return NextResponse.json(
        { error: "Missing courseContent" },
        { status: 400 }
      );
    }

    const result = await generateQuizForCourse({
      courseContent: body.courseContent,
      numQuestions: body.numQuestions ?? 5,
    });

    console.log("[AI QUIZ] Generated questions:", result.questions.length);

    return NextResponse.json(result, { status: 200 });
  } catch (err: any) {
    console.error("[AI QUIZ] ERROR in route:", err);
    return NextResponse.json(
      {
        error: "Internal error while generating quiz",
        detail: String(err?.message || err),
      },
      { status: 500 }
    );
  }
}
