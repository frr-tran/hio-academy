
'use server';

/**
 * @fileOverview A server-side service for processing videos.
 * This service is intended to be used only by Genkit flows and tools,
 * not directly by Next.js components, to avoid bundling issues with ffmpeg.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';

// Set the ffmpeg path explicitly using the imported module
ffmpeg.setFfmpegPath(ffmpegInstaller.path);

// Trả về mảng frame dưới dạng dataURL base64 (ảnh jpg)
export async function extractFramesDirect(videoUrl: string): Promise<string[]> {
  console.log('[extractFramesDirect] videoUrl=', videoUrl);
  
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

    // 3. Gọi ffmpeg để cắt vài frame đại diện bằng fluent-ffmpeg
    const framePattern = 'frame-%02d.jpg';
    await new Promise<void>((resolve, reject) => {
      ffmpeg(inputPath)
        .outputOptions([
          '-vf', 'fps=1,scale=640:-1', // Lấy ~1 frame/giây và scale nhỏ
          '-vframes', '4' // Giới hạn 4 frame
        ])
        .output(path.join(tmpDir, framePattern))
        .on('end', () => {
          console.log('[ffmpeg] Frame extraction finished.');
          resolve();
        })
        .on('error', (err) => {
          console.error('[ffmpeg] Error:', err.message);
          reject(new Error(`ffmpeg processing failed: ${err.message}`));
        })
        .run();
    });

    // 4. Đọc các frame .jpg và convert sang dataURL base64
    const files = (await fs.readdir(tmpDir))
      .filter(f => f.startsWith('frame-') && f.endsWith('.jpg'))
      .sort();

    if (files.length === 0) {
      throw new Error('ffmpeg ran but produced no output frames.');
    }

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
