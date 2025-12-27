
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import {
  GenerateQuizInput,
} from "@/ai/flows/generate-quiz-flow";
import { generateQuizForCourse } from "@/ai/flows/generate-quiz-flow";

export async function POST(req: NextRequest) {
  console.log("[API QUIZ] Request received.");
  try {
    const body = (await req.json()) as GenerateQuizInput;

    console.log("[API QUIZ] Incoming body:", JSON.stringify(body).slice(0, 500));

    // Validate input: must have either courseId or courseContent
    if (!body.courseId && (!body.courseContent || (!body.courseContent.vi && !body.courseContent.en))) {
      console.error("[API QUIZ] Missing courseId or courseContent");
      return NextResponse.json(
        { error: "Missing courseId or courseContent" },
        { status: 400 }
      );
    }

    console.log("[API QUIZ] Calling generateQuizForCourse flow...");
    const result = await generateQuizForCourse({
      courseId: body.courseId,
      courseContent: body.courseContent,
      numQuestions: body.numQuestions ?? 10,
    });

    console.log("[API QUIZ] Flow finished. Generated questions:", result.questions.length);

    return NextResponse.json(result, { status: 200 });
  } catch (err: any) {
    console.error("[API QUIZ] CRITICAL ERROR IN ROUTE:", err);
    console.error("[API QUIZ] Error stack:", err.stack);
    return NextResponse.json(
      {
        error: "Internal error while generating quiz",
        detail: String(err?.message || err),
      },
      { status: 500 }
    );
  }
}
