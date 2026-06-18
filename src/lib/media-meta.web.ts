import type { MediaItem } from './timeline';

/**
 * Web build: normalize video durations to milliseconds. The web image picker
 * reports `duration` in *seconds* (from HTMLVideoElement.duration), whereas the
 * rest of the app — and the native picker — use milliseconds. We always re-probe
 * each video and write an authoritative millisecond value so the 90s auto-timing
 * math and render progress are correct. Photos pass straight through.
 */
export async function fillVideoDurations(items: MediaItem[]): Promise<MediaItem[]> {
  return Promise.all(
    items.map(async (item) => {
      if (item.type !== 'video') return item;
      try {
        return { ...item, durationMs: await probeDurationMs(item.uri) };
      } catch {
        // best-effort: if the seconds value is all we have, convert it to ms
        return item.durationMs ? { ...item, durationMs: item.durationMs * 1000 } : item;
      }
    }),
  );
}

function probeDurationMs(uri: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      const d = video.duration;
      resolve(Number.isFinite(d) ? Math.round(d * 1000) : 0);
    };
    video.onerror = () => reject(new Error('Could not read video metadata.'));
    video.src = uri;
  });
}
