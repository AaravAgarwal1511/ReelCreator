/**
 * Pure duration logic for the reel timeline.
 *
 * Rules:
 *  - Videos are NEVER trimmed; their native duration is always used as-is.
 *  - Photos share a single uniform on-screen duration.
 *  - "auto" mode: photos auto-size so the whole reel is exactly TARGET_SECONDS.
 *  - "manual" mode: every photo uses a duration the user types; the total may
 *    then be shorter or longer than 90s (we surface that to the UI).
 *
 * Everything here is side-effect free so it can be unit tested without Expo.
 */

export const TARGET_SECONDS = 90;
/** Shortest a photo may stay on screen. */
export const MIN_PHOTO_SECONDS = 0.5;

export type MediaType = 'photo' | 'video';

export type MediaItem = {
  /** Stable unique id used as a list key. */
  id: string;
  /** Local file uri (file://...). */
  uri: string;
  type: MediaType;
  width?: number;
  height?: number;
  /** Video length in milliseconds (videos only). */
  durationMs?: number;
};

export type TimingMode = 'auto' | 'manual';

export type TimelineSummary = {
  /** Total seconds consumed by untouched videos. */
  videoSeconds: number;
  photoCount: number;
  /** Seconds each photo will be shown. */
  perPhotoSeconds: number;
  /** Final reel length in seconds. */
  totalSeconds: number;
  /** True when the reel is longer than the 90s target. */
  overTarget: boolean;
  /** True when videos alone already meet/exceed the target (photos can't fit). */
  videosFillTarget: boolean;
};

const clampMin = (n: number) => (n < MIN_PHOTO_SECONDS ? MIN_PHOTO_SECONDS : n);

/** Total seconds of all videos (their durations are never changed). */
export function videoSeconds(items: MediaItem[]): number {
  return items
    .filter((i) => i.type === 'video')
    .reduce((sum, i) => sum + (i.durationMs ?? 0) / 1000, 0);
}

export function photoCount(items: MediaItem[]): number {
  return items.filter((i) => i.type === 'photo').length;
}

/**
 * The duration (seconds) a single photo will be shown.
 * In auto mode this is derived so the reel fills 90s; in manual mode it is the
 * user's value. Always clamped to a sensible minimum.
 */
export function perPhotoSeconds(
  items: MediaItem[],
  mode: TimingMode,
  manualSeconds: number,
): number {
  const photos = photoCount(items);
  if (photos === 0) return 0;

  if (mode === 'manual') {
    return clampMin(manualSeconds);
  }

  // auto: split the time left after videos evenly across the photos
  const remaining = TARGET_SECONDS - videoSeconds(items);
  if (remaining <= 0) return MIN_PHOTO_SECONDS;
  return clampMin(remaining / photos);
}

/** Build a full summary the UI can render directly. */
export function summarize(
  items: MediaItem[],
  mode: TimingMode,
  manualSeconds: number,
): TimelineSummary {
  const vSecs = videoSeconds(items);
  const photos = photoCount(items);
  const per = perPhotoSeconds(items, mode, manualSeconds);
  const total = vSecs + photos * per;

  return {
    videoSeconds: vSecs,
    photoCount: photos,
    perPhotoSeconds: per,
    totalSeconds: total,
    // small epsilon so 90.0000001 rounding noise doesn't trip the warning
    overTarget: total > TARGET_SECONDS + 0.05,
    videosFillTarget: vSecs >= TARGET_SECONDS,
  };
}

/** "1:30" style formatter for a number of seconds. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** "3.2s" style formatter for a short duration. */
export function formatSeconds(seconds: number): string {
  return `${Math.round(seconds * 10) / 10}s`;
}
