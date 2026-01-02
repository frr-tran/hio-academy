'use server';

import { NextRequest, NextResponse } from "next/server";
import { generateQuizForCourse } from "@/ai/flows/generate-quiz-flow";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { courseId, numQuestions } = body;

        if (!courseId) {
            return NextResponse.json({ error: "Course ID is required." }, { status: 400 });
        }

        const result = await generateQuizForCourse({ courseId, numQuestions });

        return NextResponse.json(result);

    } catch (error: any) {
        console.error("[API/generate-quiz] Error:", error);
        return NextResponse.json(
            { error: `An internal server error occurred: ${error.message}` },
            { status: 500 }
        );
    }
}
