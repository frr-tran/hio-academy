
'use server';

import { assistantFlow } from './flows/assistant-flow';
import { AssistantInput, AssistantOutput } from './flows/assistant-schemas';

/**
 * This is a server action that acts as a safe bridge between the client-side
 * components and the server-side Genkit flows.
 * By calling this action, the client avoids directly importing server-heavy
 * dependencies like genkit, which resolves bundling issues with Next.js.
 */
export async function invokeAssistantFlow(input: AssistantInput): Promise<AssistantOutput> {
  return assistantFlow(input);
}
