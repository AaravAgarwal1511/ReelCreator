import type { MediaItem } from './timeline';

/**
 * On native, expo-image-picker already reports each video's duration, so this is
 * a pass-through. The web build (media-meta.web.ts) probes durations from the
 * browser since the picker may not provide them there.
 */
export async function fillVideoDurations(items: MediaItem[]): Promise<MediaItem[]> {
  return items;
}
