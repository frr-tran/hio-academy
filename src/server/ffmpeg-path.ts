import path from 'path';

export function getFfmpegPath(): string {
  // 1. Lấy đường dẫn do ffmpeg-static cung cấp
  let resolved = require('ffmpeg-static');

  // 2. ffmpeg-static có thể trả về undefined nếu không tìm được binary phù hợp
  if (!resolved) {
    throw new Error('[getFfmpegPath] ffmpeg-static did not return a path');
  }

  // 3. Chuẩn hóa absolute path (đề phòng nó trả về đường dẫn tương đối)
  resolved = path.resolve(resolved);

  console.log('[getFfmpegPath] resolved binary =', resolved);

  return resolved;
}
