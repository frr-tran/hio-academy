
'use server';

/**
 * @fileOverview A server-side service for processing videos.
 * This service is intended to be used only by Genkit flows and tools,
 * not directly by Next.js components, to avoid bundling issues with ffmpeg.
 */

import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { spawn } from 'child_process';
import ffmpeg from 'ffmpeg-static';

// Trả về mảng frame dưới dạng dataURL base64 (ảnh jpg)
export async function extractFramesDirect(videoUrl: string): Promise<string[]> {
  console.log('[extractFramesDirect] videoUrl=', videoUrl);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hio-frames-'));
  const inputPath = path.join(tmpDir, 'input.mp4');

  try {
    const res = await fetch(videoUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch video: ${res.statusText}`);
    }
    const videoBuffer = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(inputPath, videoBuffer);

    const ffmpegPath = ffmpeg;
    if (!ffmpegPath) {
        throw new Error("Could not find ffmpeg executable via ffmpeg-static.");
    }

    console.log('[extractFramesDirect] Video downloaded. Spawning ffmpeg.');
    console.log('[extractFramesDirect] Using ffmpeg at:', ffmpegPath);
    
    await new Promise<void>((resolve, reject) => {
        const ffmpegProcess = spawn(ffmpegPath, [
          '-i',
          inputPath,
          '-vf',
          'fps=1/2,scale=640:-1', // Extract 1 frame every 2 seconds, scale to 640px width
          '-vframes',
          '4', // Limit to 4 frames total
          path.join(tmpDir, 'frame-%02d.jpg'),
        ]);
  
        ffmpegProcess.stdout.on('data', (data) => {
          console.log(`ffmpeg stdout: ${data}`);
        });
        
        ffmpegProcess.stderr.on('data', (data) => {
          console.error(`ffmpeg stderr: ${data}`);
        });
  
        ffmpegProcess.on('close', (code) => {
          if (code === 0) {
            console.log('ffmpeg process exited successfully.');
            resolve();
          } else {
            console.error(`ffmpeg process exited with code ${code}`);
            reject(new Error(`ffmpeg process exited with code ${code}`));
          }
        });
  
        ffmpegProcess.on('error', (err) => {
          console.error('Failed to start ffmpeg process:', err);
          reject(err);
        });
      });

    const files = (await fs.readdir(tmpDir))
      .filter((f) => f.startsWith('frame-') && f.endsWith('.jpg'))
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
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}
