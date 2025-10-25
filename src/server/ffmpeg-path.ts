'use server';

import path from 'path';

export function getFfmpegPath(): string {
  // Using eval('require') is a trick to prevent bundlers like Webpack (used by Next.js)
  // from statically analyzing and trying to bundle the 'ffmpeg-static' module.
  // This forces the require to happen at runtime on the server, which is what we need.
  const dynamicRequire = eval('require');
  let resolved = dynamicRequire('ffmpeg-static');
  
  if (!resolved) {
    throw new Error('[getFfmpegPath] ffmpeg-static did not return a path');
  }
  
  // The path might be relative, so we resolve it to an absolute path.
  resolved = path.resolve(resolved);
  console.log('[getFfmpegPath] resolved binary =', resolved);
  
  return resolved;
}
