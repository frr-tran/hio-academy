'use server';
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';
import { config } from 'dotenv';
config();

// Export the AI instance to be used by other flows.
export const ai = genkit({
  plugins: [googleAI()],
});


// Ensure this is imported before other flows that might need server functions
import '@/firebase/server-functions';

import '@/ai/flows/admin-user-search.ts';
import '@/ai/flows/create-user-flow.ts';
import '@/ai/flows/generate-certificate-flow.ts';
import '@/ai/flows/recommend-courses-flow.ts';
import '@/ai/flows/assistant-flow.ts';
import '@/ai/flows/assistant-schemas.ts';
import '@/ai/flows/assistant-intent.ts';
import '@/ai/flows/translate-text-flow.ts';
import '@/ai/flows/translate-text.ts';
import '@/firebase/video-service';
import '@/ai/video-summarizer';
