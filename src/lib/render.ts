import { cacheDirectory } from 'expo-file-system/legacy';
// The function-based MediaLibrary API moved to /legacy in SDK 56 (the main
// entry's createAssetAsync/createAlbumAsync now throw a "deprecated" error).
// Same signatures, officially supported — mirrors expo-file-system/legacy above.
import * as MediaLibrary from 'expo-media-library/legacy';

import { renderReel as nativeRenderReel, type EncoderFrame } from '../../modules/reel-encoder';
import type { MediaItem } from './timeline';

// ---- Output format ---------------------------------------------------------
// Instagram reels are 9:16. Everything is normalized to this canvas.
const OUT_W = 1080;
const OUT_H = 1920;
const FPS = 30;
const BITRATE_BPS = 8_000_000;

/**
 * Whether to mux a silent audio track. Set this from the Part A Instagram-ingest
 * test (docs/instagram-ingest-test.md): default false (truly silent); flip to
 * true only if Instagram rejects/mishandles a video with no audio track.
 */
const WITH_SILENT_AUDIO = false;

export type RenderResult = { uri: string };

/** Label + success copy for the save button (a download on web; see render.web.ts). */
export const SAVE_LABEL = 'Save to gallery';
export const SAVE_SUCCESS = {
  title: '✓ Saved to your gallery',
  body: 'Open Instagram → new Reel → pick this video from your gallery → add your trending song.',
};

/** Strip the file:// scheme to get a plain filesystem path. */
function toPath(uri: string): string {
  return uri.replace(/^file:\/\//, '');
}

/**
 * Render the reel to a silent MP4 in the app cache using the on-device native
 * encoder (modules/reel-encoder → MediaCodec/MediaMuxer). `onProgress` receives
 * 0..1. Resolves with the file:// uri of the finished MP4.
 *
 * Videos play at full length; photos are each shown for `perPhotoSeconds`.
 * `totalDurationSeconds` is accepted for signature compatibility but progress
 * is reported by the native module.
 */
export async function renderReel(
  items: MediaItem[],
  perPhotoSeconds: number,
  _totalDurationSeconds: number,
  onProgress: (progress: number) => void,
): Promise<RenderResult> {
  if (items.length === 0) {
    throw new Error('No photos or videos selected.');
  }

  const outputUri = `${cacheDirectory}reel-${Date.now()}.mp4`;
  const outputPath = toPath(outputUri);

  const frames: EncoderFrame[] = items.map((item) =>
    item.type === 'photo'
      ? { type: 'photo', uri: item.uri, durationMs: Math.round(perPhotoSeconds * 1000) }
      : { type: 'video', uri: item.uri },
  );

  await nativeRenderReel(
    frames,
    {
      width: OUT_W,
      height: OUT_H,
      fps: FPS,
      bitrateBps: BITRATE_BPS,
      withSilentAudio: WITH_SILENT_AUDIO,
      outputPath,
    },
    onProgress,
  );

  return { uri: outputUri };
}

/**
 * Save a rendered reel to the device gallery, requesting media-library
 * permission first. Mirrors `saveReel` in render.web.ts (which downloads).
 */
export async function saveReel(uri: string): Promise<void> {
  const { granted } = await MediaLibrary.requestPermissionsAsync();
  if (!granted) {
    throw new Error('Allow access so the reel can be saved to your gallery.');
  }
  await saveToGallery(uri);
}

/**
 * Save a rendered reel into the device gallery (album "ReelCreator").
 * Caller must ensure media-library permission has been granted.
 */
async function saveToGallery(uri: string): Promise<void> {
  const asset = await MediaLibrary.createAssetAsync(uri);
  try {
    const album = await MediaLibrary.getAlbumAsync('ReelCreator');
    if (album) {
      await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
    } else {
      await MediaLibrary.createAlbumAsync('ReelCreator', asset, false);
    }
  } catch {
    // Album grouping is best-effort; the asset is already saved to the gallery.
  }
}
