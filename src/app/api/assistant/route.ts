
export const runtime = 'nodejs'; // Force Node.js runtime for ffmpeg compatibility

import { NextRequest, NextResponse } from 'next/server';
import { assistantFlow } from '@/ai/flows/assistant-flow';
import { AssistantInput } from '@/ai/flows/assistant-schemas';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AssistantInput;
    const result = await assistantFlow(body);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('[API/ASSISTANT] Error:', error);
    return NextResponse.json(
      { 
        type: 'error', 
        content: 'An internal server error occurred while processing your request.',
        quiz: [],
        suggestions: []
      },
      { status: 500 }
    );
  }
}
