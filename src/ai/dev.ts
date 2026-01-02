
'use server';

// This is the entrypoint for the Genkit developer UI.
// It imports all the flows that should be available in the UI.

// Ensure this is imported before other flows that might need server functions
import '@/firebase/server-functions';

// Import flows to register them with Genkit
import '@/ai/flows/admin-user-search.ts';
import '@/ai/flows/create-user-flow.ts';
import '@/ai/flows/generate-certificate-flow.ts';
import '@/ai/flows/recommend-courses-flow.ts';
import '@/ai/flows/assistant-flow.ts';
import '@/ai/flows/assistant-schemas.ts';
import '@/ai/flows/assistant-intent.ts';
import '@/ai/flows/translate-text-flow.ts';
import '@/ai/flows/generate-form-fields-flow.ts';
// DO NOT import video-service here. It will be imported dynamically inside assistant-flow.
// import '@/firebase/video-service'; 
import '@/ai/video-summarizer';

    