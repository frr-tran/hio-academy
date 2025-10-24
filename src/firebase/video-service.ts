
'use server';

import * as ffmpeg from 'fluent-ffmpeg';
import * as ffmpegPath from '@ffmpeg-installer/ffmpeg';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ai } from '@/ai/genkit';
import { z } from 'zod';

console.log('Video service loaded by Genkit.');

// Set the path for fluent-ffmpeg to find the ffmpeg executable
ffmpeg.setFfmpegPath(ffmpegPath.path);

/**
 * Downloads a video from a URL, extracts a specified number of frames,
 * and returns them as base64 encoded strings.
 *
 * @param videoUrl The public URL of the video file.
 * @param numFrames The number of frames to extract.
 * @returns A promise that resolves to an array of base64 encoded frame strings.
 */
export async function extractFramesFromVideo(videoUrl: string, numFrames: number): Promise<string[]> {
    console.log(`Starting frame extraction for: ${videoUrl}`);
    
    // Create temporary file paths
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frames-'));
    const tempVideoPath = path.join(tempDir, 'video.mp4');

    try {
        // 1. Download the video file
        const videoResponse = await fetch(videoUrl);
        if (!videoResponse.ok) {
            throw new Error(`Failed to download video: ${videoResponse.statusText}`);
        }
        const videoBuffer = await videoResponse.arrayBuffer();
        fs.writeFileSync(tempVideoPath, Buffer.from(videoBuffer));
        console.log(`Video downloaded to: ${tempVideoPath}`);

        // 2. Get video duration using ffprobe
        const duration: number = await new Promise((resolve, reject) => {
            ffmpeg.ffprobe(tempVideoPath, (err, metadata) => {
                if (err) {
                    return reject(new Error(`ffprobe error: ${err.message}`));
                }
                const duration = metadata.format.duration;
                if (duration === undefined) {
                    return reject(new Error("Could not determine video duration."));
                }
                resolve(duration);
            });
        });
        console.log(`Video duration: ${duration} seconds`);

        // 3. Extract frames at calculated intervals
        const framePromises: Promise<string>[] = [];
        const interval = duration / (numFrames + 1);

        for (let i = 1; i <= numFrames; i++) {
            const timestamp = interval * i;
            const outputFilename = `frame-${i}.jpg`;
            const outputPath = path.join(tempDir, outputFilename);

            const framePromise: Promise<string> = new Promise((resolve, reject) => {
                ffmpeg(tempVideoPath)
                    .seekInput(timestamp)
                    .frames(1)
                    .output(outputPath)
                    .on('end', () => {
                        console.log(`Extracted frame ${i} at ${timestamp}s`);
                        const frameBuffer = fs.readFileSync(outputPath);
                        resolve(frameBuffer.toString('base64'));
                    })
                    .on('error', (err) => {
                        console.error(`Error extracting frame ${i}:`, err);
                        reject(new Error(`ffmpeg error: ${err.message}`));
                    })
                    .run();
            });
            framePromises.push(framePromise);
        }

        const base64Frames = await Promise.all(framePromises);
        console.log("All frames extracted successfully.");
        return base64Frames;

    } catch (error) {
        console.log('An error occurred during frame extraction:', error);
        throw error; // Re-throw the error to be caught by the caller
    } finally {
        // 4. Clean up temporary files
        if (fs.existsSync(tempDir)) {
            fs.rm(tempDir, { recursive: true, force: true }, (err) => {
                if (err) console.error(`Failed to clean up temp directory ${tempDir}:`, err);
                else console.log(`Cleaned up temp directory: ${tempDir}`);
            });
        }
    }
}

export const videoFrameExtractorTool = ai.defineTool(
    {
      name: 'videoFrameExtractorTool',
      description: 'Extracts frames from a video URL and returns them as base64 strings.',
      inputSchema: z.object({
        videoUrl: z.string().describe('The public URL of the video to process.'),
        numFrames: z.number().describe('The number of frames to extract from the video.'),
      }),
      outputSchema: z.array(z.string()).describe('An array of base64-encoded image strings.'),
    },
    async ({ videoUrl, numFrames }) => {
      return await extractFramesFromVideo(videoUrl, numFrames);
    }
  );
  
