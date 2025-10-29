'use server';
/**
 * @fileOverview A helper flow to classify the user's intent.
 * This is the first stage of the assistant flow.
 *
 * - classifyIntent - A function that classifies the user's query into a specific category.
 */
import { ai } from '@/ai/genkit';

export async function classifyIntent({
  query,
}: {
  query: string;
}): Promise<
  'summary' | 'clarification' | 'suggestion' | 'quiz'
> {
  // Simple keyword matching for common suggestion queries in Vietnamese
  const suggestionKeywords = [
    'gợi ý', 'suggest', 'recommend', 'khóa học tiếp theo', 'học gì tiếp', 'lộ trình'
  ];
  if (suggestionKeywords.some(kw => query.toLowerCase().includes(kw))) {
    return 'suggestion';
  }
  
  const { output } = await ai.generate({
    model: 'googleai/gemini-2.5-flash',
    prompt: `
Phân loại yêu cầu của người dùng thành đúng MỘT trong các nhãn sau:
- "summary": họ muốn tóm tắt bài học / khóa học.
- "clarification": họ muốn giải thích / hỏi kiến thức / chào hỏi / hỏi chung.
- "suggestion": họ hỏi nên học gì tiếp theo, gợi ý khóa học tiếp theo, lộ trình tiếp theo.
- "quiz": họ muốn kiểm tra, làm bài test, câu hỏi trắc nghiệm.

Chỉ trả về 1 từ trong 4 từ đó, không thêm gì khác.
Câu hỏi người dùng: "${query}"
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
