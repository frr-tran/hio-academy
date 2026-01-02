
'use server';

import { NextRequest, NextResponse } from "next/server";
import { generateFormFieldsForCourse } from "@/ai/flows/generate-form-fields-flow";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { courseId, numFields } = body;

        if (!courseId) {
            return NextResponse.json({ error: "Course ID is required." }, { status: 400 });
        }

        const result = await generateFormFieldsForCourse({ courseId, numFields });

        return NextResponse.json(result);

    } catch (error: any) {
        console.error("[API/generate-form-fields] Error:", error);
        // Return a more specific error message if available
        return NextResponse.json(
            { error: `An internal server error occurred: ${error.message}` },
            { status: 500 }
        );
    }
}
