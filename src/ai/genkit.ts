'use server';
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';
import { config } from 'dotenv';
config();

// This file is responsible for initializing and exporting the AI instance.
// All other flows should import the 'ai' object from this file.

export const ai = genkit({
  plugins: [googleAI()],
});
