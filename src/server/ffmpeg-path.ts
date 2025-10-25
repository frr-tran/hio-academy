'use server';

let cachedPath: string | null = null;

export function getFfmpegPath(): string {
  if (cachedPath) return cachedPath;

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ffmpegStatic = require('ffmpeg-static');

  if (!ffmpegStatic || typeof ffmpegStatic !== 'string') {
    throw new Error('ffmpeg-static did not return a valid path');
  }

  cachedPath = ffmpegStatic as string;
  console.log('[getFfmpegPath] resolved binary =', cachedPath);
  return cachedPath;
}
