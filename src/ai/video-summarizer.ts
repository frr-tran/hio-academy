'use server';

import { extractFramesDirect } from '@/firebase/video-service';
import { GoogleGenerativeAI } from '@google/generative-ai'; 

export async function summarizeVideoLesson({
  fileUrl,
  courseTitle,
  lessonTitle,
  userQuery,
}: {
  fileUrl: string;
  courseTitle?: string;
  lessonTitle?: string;
  userQuery?: string;
}): Promise<string> {
  // 1. Lấy frame
  const frames = await extractFramesDirect(fileUrl);
  if (!frames || frames.length === 0) {
    throw new Error('Không trích được frame từ video');
  }
  const limitedFrames = frames.slice(0, 4);

  // 2. Chuẩn bị parts (text + images base64) theo @google/generative-ai
  const promptText = `
Bạn là HioTutor.
NHIỆM VỤ:
- Dựa trên các khung hình từ video bài học, hãy tóm tắt nội dung bài học đang dạy gì.
- Viết ngắn gọn, tiếng Việt, dễ hiểu cho người mới học nghề chăm sóc.
- KHÔNG bịa chi tiết không thể suy ra từ hình.

Bối cảnh:
- Khóa học: ${courseTitle || 'Không rõ'}
- Bài học: ${lessonTitle || 'Không rõ'}
- Câu hỏi người dùng: "${userQuery || ''}"
`;

  const parts: any[] = [{ text: promptText }];

  for (const dataUrl of limitedFrames) {
    const [header, base64] = dataUrl.split(',');
    const mimeType = header.split(':')[1].split(';')[0];
    parts.push({
      inlineData: {
        mimeType,
        data: base64,
      },
    });
  }

  // 3. Gọi Gemini Vision trực tiếp
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY as string);
  const model = genAI.getGenerativeModel({ model: 'gemini-pro-vision' });

  const result = await model.generateContent({
    contents: [
      {
        role: 'user',
        parts,
      },
    ],
  });

  const response = await result.response;
  const text = response.text();
  return text.trim();
}
