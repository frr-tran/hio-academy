
export const runtime = 'nodejs'; // Force Node.js runtime for ffmpeg compatibility

import { NextRequest, NextResponse } from 'next/server';
import { assistantFlow } from '@/ai/flows/assistant-flow';
import { AssistantInput } from '@/ai/flows/assistant-schemas';
import { getFirestore, doc, collection, getDocs, orderBy, query } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';

async function getChatHistory(userId: string, threadId: string): Promise<{role: 'user' | 'assistant', content: string}[]> {
    const { firestore } = initializeFirebase();
    const messagesCol = collection(firestore, 'users', userId, 'assistantThreads', threadId, 'messages');
    const q = query(messagesCol, orderBy('createdAt', 'asc'));
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
        return [];
    }
    return snapshot.docs.map(doc => ({
        role: doc.data().role,
        content: doc.data().content,
    }));
}


export async function POST(req: NextRequest) {
  console.log('[API/ASSISTANT] incoming request pid=', process.pid, 'cwd=', process.cwd());
  try {
    const body = (await req.json()) as AssistantInput & { threadId?: string };
    
    let history: { role: 'user' | 'assistant'; content: string }[] = [];
    if (body.threadId && body.userId) {
        history = await getChatHistory(body.userId, body.threadId);
    }
    
    // Add chatHistory to the input for the flow
    const inputWithHistory: AssistantInput = {
        ...body,
        chatHistory: history,
    };

    const result = await assistantFlow(inputWithHistory);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('[API/ASSISTANT] Error:', error);
    return NextResponse.json(
      { 
        type: 'error', 
        content: `An internal server error occurred: ${error.message}`,
        quiz: [],
        suggestions: []
      },
      { status: 500 }
    );
  }
}
