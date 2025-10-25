let cachedPath: string | null = null;

export function getFfmpegPath(): string {
  if (cachedPath) return cachedPath;

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ffmpeg = require('@ffmpeg-installer/ffmpeg');

  if (!ffmpeg || typeof ffmpeg.path !== 'string') {
    throw new Error('@ffmpeg-installer/ffmpeg did not return a valid path');
  }

  cachedPath = ffmpeg.path;
  console.log('[getFfmpegPath] resolved binary =', cachedPath);
  return cachedPath;
}