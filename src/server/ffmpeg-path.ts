'use server';

// CHỈ chạy trong Node runtime thật, không cho client bundler đụng vào.

export function getFfmpegPath() {
  // dùng require dynamic để Next không cố phân tích lúc build
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ffmpeg = require('@ffmpeg-installer/ffmpeg');
  return ffmpeg.path;
}
