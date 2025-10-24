'use server';

/**
 * @fileOverview A server-side service for processing videos.
 * This service is intended to be used only by Genkit flows and tools,
 * not directly by Next.js components, to avoid bundling issues with ffmpeg.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import * as fluent_ffmpeg from 'fluent-ffmpeg';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

console.log('Video service loaded by Genkit.');

// IMPORTANT: This function contains native dependencies (ffmpeg) and should only
// be called from a Genkit Tool within a server environment, not from a Next.js page.
export async function extractFramesFromVideo(videoUrl: string): Promise<string[]> {
  const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
  fluent_ffmpeg.setFfmpegPath(ffmpegPath);

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frames-'));
  const videoFileName = `input-${Date.now()}.mp4`;
  const tempVideoPath = path.join(tempDir, videoFileName);
  const framePromises: Promise<string>[] = [];

  try {
    // 1. Download the video from Firebase Storage URL
    const response = await fetch(videoUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch video: ${response.statusText}`);
    }
    const videoBuffer = await response.arrayBuffer();
    fs.writeFileSync(tempVideoPath, Buffer.from(videoBuffer));

    // 2. Extract frames using fluent-ffmpeg
    await new Promise<void>((resolve, reject) => {
      fluent_ffmpeg(tempVideoPath)
        .on('end', () => resolve())
        .on('error', (err) => reject(new Error('FFMPEG error: ' + err.message)))
        .screenshots({
          count: 10,
          folder: tempDir,
          filename: 'frame-%i.png',
          size: '320x?',
        });
    });

    // 3. Read frames and convert to base64
    const frameFiles = fs.readdirSync(tempDir).filter(f => f.startsWith('frame-'));
    for (const frameFile of frameFiles) {
      const framePath = path.join(tempDir, frameFile);
      const frameData = fs.readFileSync(framePath).toString('base64');
      framePromises.push(Promise.resolve(`data:image/png;base64,${frameData}`));
    }

    return Promise.all(framePromises);
  } catch (error) {
    console.error('Error in extractFramesFromVideo:', error);
    throw error; // Re-throw to be caught by the flow
  } finally {
    // 4. Cleanup temporary files
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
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
    return extractFramesFromVideo(videoUrl);
  }
);
