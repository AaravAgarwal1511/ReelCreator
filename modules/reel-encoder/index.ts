import ReelEncoder from './src/ReelEncoderModule';
import { EncoderFrame, EncoderOptions } from './src/ReelEncoder.types';

export * from './src/ReelEncoder.types';
export { default } from './src/ReelEncoderModule';

/**
 * Encode ordered frames into a single MP4 at `options.outputPath`.
 * `onProgress` receives 0..1. Resolves to the output path on success.
 */
export async function renderReel(
  frames: EncoderFrame[],
  options: EncoderOptions,
  onProgress?: (progress: number) => void,
): Promise<string> {
  const sub = onProgress
    ? ReelEncoder.addListener('onProgress', (e) => onProgress(e.progress))
    : undefined;
  try {
    return await ReelEncoder.renderReel(frames, options);
  } finally {
    sub?.remove();
  }
}
