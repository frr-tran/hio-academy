'use server';

import path from 'path';

export function getFfmpegPath(): string {
  let resolved = require('ffmpeg-static');
  if (!resolved) {
    throw new Error('[getFfmpegPath] ffmpeg-static did not return a path');
  }
  resolved = path.resolve(resolved);
  console.log('[getFfmpegPath] resolved binary =', resolved);
  return resolved;
}
