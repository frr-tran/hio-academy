
'use server';

import { spawn } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { getFfmpegPath } from '@/server/ffmpeg-path';

// Trả về mảng frame dưới dạng dataURL base64 (ảnh jpg)
export async function extractFramesDirect(videoUrl: string): Promise<string[]> {
  const ffmpegPath = getFfmpegPath();
  console.log('[extractFramesDirect] ffmpegPath =', ffmpegPath);

  // 1. Thư mục tạm runtime (luôn tồn tại trên Node, kể cả serverless)
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hio-frames-'));
  const inputPath = path.join(tmpDir, 'input.mp4');

  try {
    // 2. Download video
    const res = await fetch(videoUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch video: ${res.status} ${res.statusText}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(inputPath, buf);

    // 3. Cắt frame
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

      ff.on('error', (err) => {
        console.error('[extractFramesDirect] spawn error:', err);
        reject(err);
      });

      ff.stderr?.on('data', (chunk) => {
        console.error('[extractFramesDirect] ffmpeg stderr:', chunk.toString());
      });

      ff.on('close', (code) => {
        console.log('[extractFramesDirect] ffmpeg exited code', code);
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}`));
      });
    });

    // 4. Load frames -> dataURL
    const files = (await fs.readdir(tmpDir))
      .filter(f => f.startsWith('frame-') && f.endsWith('.jpg'))
      .sort();

    const dataUrls: string[] = [];
    for (const file of files) {
      const imgBuf = await fs.readFile(path.join(tmpDir, file));
      dataUrls.push(`data:image/jpeg;base64,${imgBuf.toString('base64')}`);
    }

    return dataUrls;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}
