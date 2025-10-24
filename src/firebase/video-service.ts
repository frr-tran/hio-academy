
'use server';

/**
 * @fileOverview A server-side service for processing videos.
 * This service is intended to be used only by Genkit flows and tools,
 * not directly by Next.js components, to avoid bundling issues with ffmpeg.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { spawn } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

// Trả về mảng frame dưới dạng dataURL base64 (ảnh jpg)
export async function extractFramesDirect(videoUrl: string): Promise<string[]> {
  const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;

  // 1. Tạo thư mục tạm
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hio-frames-'));
  const inputPath = path.join(tmpDir, 'input.mp4');

  try {
    // 2. Download video về file tạm
    const res = await fetch(videoUrl);
    if (!res.ok) {
        throw new Error(`Failed to fetch video: ${res.statusText}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(inputPath, buf);

    // 3. Gọi ffmpeg để cắt vài frame đại diện
    //    -vf select=not(mod(n\,200)) lấy 1 frame mỗi ~200 frame
    //    -vframes 4: giới hạn 4 frame tối đa để tránh prompt quá nặng
    const framePattern = path.join(tmpDir, 'frame-%02d.jpg');
    await new Promise<void>((resolve, reject) => {
      const ff = spawn(ffmpegPath, [
        '-i', inputPath,
        '-vf', 'select=not(mod(n\\,200)),scale=640:-1',
        '-vframes', '4',
        framePattern,
        '-hide_banner',
        '-loglevel', 'error',
      ]);

      ff.on('error', reject);
      ff.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}`));
      });
    });

    // 4. Đọc các frame .jpg và convert sang dataURL base64
    const files = (await fs.readdir(tmpDir))
      .filter(f => f.startsWith('frame-') && f.endsWith('.jpg'))
      .sort();

    const dataUrls: string[] = [];
    for (const file of files) {
      const imgBuf = await fs.readFile(path.join(tmpDir, file));
      const base64 = imgBuf.toString('base64');
      dataUrls.push(`data:image/jpeg;base64,${base64}`);
    }
    
    return dataUrls;

  } catch (error) {
    console.error('Error in extractFramesDirect:', error);
    throw error;
  } finally {
    // 5. Cleanup
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}


// Genkit Tool to safely expose the video processing function
export const videoFrameExtractorTool = ai.defineTool(
  {
    name: 'videoFrameExtractorTool',
    description: 'Extracts a series of image frames from a video URL. Use this to get context from a video for summarization.',
    inputSchema: z.string().url().describe("The public URL of the video to process."),
    outputSchema: z.array(z.string()).describe("An array of base64 encoded image data URIs."),
  },
  async (videoUrl) => {
    // The tool now calls the direct extraction function.
    return extractFramesDirect(videoUrl);
  }
);

    