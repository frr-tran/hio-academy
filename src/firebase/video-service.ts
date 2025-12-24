
'use server';

import { spawn } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { getFfmpegPath } from '@/server/ffmpeg-path';

// Trả về mảng frame dưới dạng dataURL base64 (ảnh jpg)
export async function extractFramesDirect(videoUrl: string): Promise<string[]> {
  // 👇 QUAN TRỌNG: lấy ffmpegPath ngay trong hàm, KHÔNG ở top-level
  const ffmpegPath = await getFfmpegPath();

  // log để debug runtime thực sự dùng path nào
  console.log('[extractFramesDirect] ffmpegPath at runtime =', ffmpegPath);

  // Đảm bảo file có quyền thực thi
  try {
    await fs.chmod(ffmpegPath, 0o755);
  } catch (e) {
    console.warn('[extractFramesDirect] Cảnh báo chmod (có thể bỏ qua trên một số môi trường):', e);
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hio-frames-'));
  const inputPath = path.join(tmpDir, 'input.mp4');

  try {
    // download video
    const res = await fetch(videoUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch video: ${res.status} ${res.statusText}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(inputPath, buf);

    // ffmpeg -> frame-%02d.jpg
    const framePattern = path.join(tmpDir, 'frame-%02d.jpg');

    await new Promise<void>((resolve, reject) => {
      const ff = spawn(ffmpegPath, [
        '-i', inputPath,
        '-vf', 'select=not(mod(n\\,200)),scale=640:-1',
        '-vframes', '4',
        framePattern,
        '-hide_banner',
        '-loglevel', 'error',
      ], {
        stdio: 'ignore',
      });

      ff.on('error', (err) => {
        console.error('[ffmpeg spawn error]', err);
        reject(err);
      });

      ff.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`ffmpeg exited with code ${code}`));
        }
      });
    });

    // đọc frame thành dataURL
    const files = (await fs.readdir(tmpDir))
      .filter(f => f.startsWith('frame-') && f.endsWith('.jpg'))
      .sort();

    const dataUrls: string[] = [];
    for (const file of files) {
      const imgBuf = await fs.readFile(path.join(tmpDir, file));
      dataUrls.push(`data:image/jpeg;base64,${imgBuf.toString('base64')}`);
    }

    return dataUrls;
  } catch (err) {
    console.error('[extractFramesDirect] failed:', err);
    throw err; // bubble ra cho assistantFlow catch
  } finally {
    // 5. cleanup
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
