// CHỈ chạy trong Node runtime thật, không cho client bundler đụng vào.

let cachedPath: string | null = null;

export function getFfmpegPath() {
  if (cachedPath) return cachedPath;

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ffmpegStatic = require('ffmpeg-static');

  if (!ffmpegStatic) {
    throw new Error('ffmpeg-static did not return a path');
  }

  // Ở nhiều môi trường (Next.js node runtime), ffmpegStatic là string tuyệt đối
  cachedPath = ffmpegStatic as string;

  console.log('[ffmpeg] using binary at:', cachedPath);

  return cachedPath;
}
