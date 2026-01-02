
'use server';

import path from 'path';

export async function getFfmpegPath(): Promise<string> {
  // Check if running inside the Next.js build environment (which is Linux)
  // or a local environment.
  // The project root for the build environment is /workspace
  const isBuildEnvironment = process.cwd() === '/workspace';
  
  // Construct the path relative to the project root.
  const relativePath = isBuildEnvironment 
      ? 'bin/ffmpeg' 
      : 'bin/ffmpeg'; // Assuming the bin directory is at the root locally too

  const ffmpegPath = path.resolve(process.cwd(), relativePath);

  // console.log('[getFfmpegPath] Resolved ffmpeg path:', ffmpegPath);
  
  return ffmpegPath;
}
