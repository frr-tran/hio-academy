import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';
import { config } from 'dotenv';

// Load environment variables from .env file
config();

// This file is responsible for initializing and exporting the AI instance.
// All other flows should import the 'ai' object from this file.
// The googleAI() plugin will automatically use the GEMINI_API_KEY from the environment.
export const ai = genkit({
  plugins: [googleAI()],
});
