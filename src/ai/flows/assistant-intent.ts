
'use server';
/**
 * @fileOverview A helper flow to classify the user's intent.
 * This is the first stage of the assistant flow.
 *
 * - classifyIntent - A function that classifies the user's query into a specific category.
 */
import { ai } from '@/ai/genkit';

function normalizeString(str: string): string {
    return str
        .toLowerCase()
        .normalize("NFD") // Decompose accented characters
        .replace(/[\u0300-\u036f]/g, "") // Remove diacritics
        .replace(/[.,!?;]/g, ""); // Remove punctuation
}


export async function classifyIntent({
  query,
  history,
  language,
}: {
  query: string;
  history: any[];
  language: 'vi' | 'en';
}): Promise<
  'summary' | 'clarification' | 'suggestion' | 'quiz'
> {
  // Simple keyword matching for common suggestion queries in both languages
  const suggestionKeywords = [
    // Vietnamese
    'goi y', 'suggest', 'recommend', 'khoa hoc tiep theo', 'hoc gi tiep', 'lo trinh',
    'nen hoc gi', 'tim khoa hoc', 'muon hoc them', 'nang cao ky nang', 'cai thien',
    // English
    'suggest', 'recommend', 'what next', 'next course', 'learning path', 'what should i learn', 'find a course'
  ];

  const normalizedQuery = normalizeString(query);

  if (suggestionKeywords.some(kw => normalizedQuery.includes(kw))) {
    return 'suggestion';
  }
  
  const { output } = await ai.generate({
    model: 'googleai/gemini-2.5-flash',
    prompt: `
Classify the user's request into exactly ONE of the following labels:
- "summary": they want a summary of the lesson/course.
- "clarification": they want an explanation, are asking for knowledge, greeting, or asking a general question.
- "suggestion": they are asking what to learn next, for course suggestions, a learning path, or expressing a goal to learn a new skill.
- "quiz": they want a test, a quiz, or multiple-choice questions.

Only return one of the four words, nothing else.
User's request: "${query}"
`,
  });

  const intentRaw = (output?.text || '').trim().toLowerCase();

  if (
    intentRaw.includes('summary')
    || /tóm tắt|tom tat|summary/i.test(query)
  ) return 'summary';

  if (intentRaw.includes('quiz')) return 'quiz';
  if (intentRaw.includes('suggestion')) return 'suggestion';
  return 'clarification';
}
