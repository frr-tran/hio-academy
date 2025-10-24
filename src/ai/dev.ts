'use server';
import { config } from 'dotenv';
config();

import '@/ai/flows/admin-user-search.ts';
import '@/ai/flows/create-user-flow.ts';
import '@/ai/flows/generate-certificate-flow.ts';
import '@/ai/flows/recommend-courses-flow.ts';
import '@/ai/flows/assistant-flow.ts';
import '@/ai/flows/assistant-schemas.ts';
