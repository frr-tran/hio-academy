
'use server';

import { NextRequest, NextResponse } from "next/server";
import { generateFormFieldsForCourse } from "@/ai/flows/generate-form-fields-flow";

// We need a way to stream debug messages back to the client.
// A simple event stream is a good way to do this.
function createEventStream(res: WritableStreamDefaultWriter<Uint8Array>) {
    const encoder = new TextEncoder();
    return {
        write: (data: object) => {
            res.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        },
        close: () => {
            res.close();
        },
    };
}

export async function POST(req: NextRequest) {
    let stream;
    try {
        const body = await req.json();
        // The API now expects courseContent directly and other options
        const { courseContent, numFields, questionTypes } = body;
        
        const responseStream = new TransformStream();
        stream = responseStream.writable.getWriter();
        const eventStream = createEventStream(stream);

        const onDebug = (message: string, data?: any) => {
            eventStream.write({ type: 'debug', message, data });
        };
        
        onDebug('API route received request.');

        if (!courseContent) {
             onDebug('Error: Course content is required.');
             eventStream.write({ type: 'error', message: 'Course content is required.' });
             eventStream.close();
             return new NextResponse(responseStream.readable, { status: 400, headers: { 'Content-Type': 'text/event-stream' } });
        }

        // Call the flow with all the provided data
        generateFormFieldsForCourse({ courseContent, numFields, questionTypes, onDebug })
            .then(result => {
                 eventStream.write({ type: 'result', payload: result });
                 eventStream.close();
            })
            .catch(error => {
                console.error("[API/generate-form-fields] Flow Error:", error);
                eventStream.write({ type: 'error', message: error.message || 'An unknown error occurred in the AI flow.' });
                eventStream.close();
            });

        return new NextResponse(responseStream.readable, {
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            },
        });

    } catch (error: any) {
        console.error("[API/generate-form-fields] Outer Error:", error);
        const errorMessage = `An internal server error occurred: ${error.message}`;
        if (stream) {
            const eventStream = createEventStream(stream);
            eventStream.write({ type: 'error', message: errorMessage });
            eventStream.close();
        }
        return new NextResponse(JSON.stringify({ error: errorMessage }), { status: 500 });
    }
}
