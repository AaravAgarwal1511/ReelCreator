// Web render backend. The native module (MediaCodec) does not exist in the
// browser, so on web we draw every frame onto a 1080×1920 <canvas> and capture
// it with MediaRecorder. Metro resolves this file (`render.web.ts`) for web and
// `render.ts` for native, so the two share one interface:
//   renderReel(items, perPhotoSeconds, total, onProgress) -> { uri }
//   saveReel(uri)            // web: download the file
//   SAVE_LABEL / SAVE_SUCCESS
import type { MediaItem } from './timeline';

// ---- Output format (mirrors render.ts) -------------------------------------
const OUT_W = 1080;
const OUT_H = 1920;
const FPS = 30;
const BITRATE_BPS = 8_000_000;

export type RenderResult = { uri: string };

/** The save button is a download in the browser (no gallery). */
export const SAVE_LABEL = 'Download';
export const SAVE_SUCCESS = {
  title: '✓ Downloaded',
  body: 'Find the video in your downloads, copy it to your phone, then open Instagram → new Reel → pick it → add your trending song.',
};

/** Prefer MP4/H.264 (what Instagram wants); fall back to WebM where MP4 muxing isn't available. */
function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t));
}

/** Cover-crop (fill the canvas, crop the overflow) — used for photos. */
function drawCover(ctx: CanvasRenderingContext2D, src: ImageBitmap) {
  const scale = Math.max(OUT_W / src.width, OUT_H / src.height);
  const dw = src.width * scale;
  const dh = src.height * scale;
  ctx.drawImage(src, (OUT_W - dw) / 2, (OUT_H - dh) / 2, dw, dh);
}

/** Letterbox-fit (whole frame visible, black bars) — used for videos. */
function drawContain(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const scale = Math.min(OUT_W / w, OUT_H / h);
  const dw = w * scale;
  const dh = h * scale;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  return { x: (OUT_W - dw) / 2, y: (OUT_H - dh) / 2, dw, dh };
}

/** Decode a picked image into an orientation-corrected bitmap. */
async function loadBitmap(uri: string): Promise<ImageBitmap> {
  const blob = await (await fetch(uri)).blob();
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

/** Hold a freshly-drawn frame on the canvas for `durationMs`, redrawing each tick so the stream keeps flowing. */
function holdFrame(draw: () => void, durationMs: number, onElapsed: (ms: number) => void): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const tick = (now: number) => {
      const t = now - start;
      draw();
      onElapsed(Math.min(t, durationMs));
      if (t >= durationMs) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Play a video through to the end, drawing every frame letterboxed onto the canvas. Resolves with its real duration (ms). */
function playVideo(
  ctx: CanvasRenderingContext2D,
  uri: string,
  onElapsed: (ms: number) => void,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = uri;
    video.muted = true; // muted lets it autoplay without a user gesture
    video.playsInline = true;
    video.preload = 'auto';
    // The element must be in the DOM for the browser to reliably decode and
    // advance frames; a detached <video> is throttled/paused on many browsers
    // (it would record as a frozen/black frame). Hide it off-screen instead.
    video.style.cssText =
      'position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body.appendChild(video);

    const start = performance.now();
    let finished = false;

    const drawOnce = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        const { x, y, dw, dh } = drawContain(ctx, video.videoWidth, video.videoHeight);
        ctx.drawImage(video, x, y, dw, dh);
      }
      onElapsed(performance.now() - start);
    };

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
      video.remove();
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      drawOnce();
      const ms = (Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : (performance.now() - start) / 1000) * 1000;
      cleanup();
      resolve(ms);
    };

    // Prefer requestVideoFrameCallback (fires once per decoded frame) and fall
    // back to requestAnimationFrame where it isn't available.
    const hasRVFC = typeof (video as any).requestVideoFrameCallback === 'function';
    const pump = () => {
      if (finished || video.ended) return finish();
      drawOnce();
      if (hasRVFC) (video as any).requestVideoFrameCallback(pump);
      else requestAnimationFrame(pump);
    };

    video.onended = finish;
    video.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('Could not play one of the selected videos.'));
    };
    video.onplaying = pump;
    video.play().catch((e) => {
      cleanup();
      reject(e instanceof Error ? e : new Error('Could not play one of the selected videos.'));
    });
  });
}

/**
 * Render the reel to a silent video Blob in the browser and resolve with a
 * blob: URL. Videos play full-length; photos are shown for `perPhotoSeconds`.
 * Recording is real-time (a 90s reel takes ~90s) — keep the tab focused.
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
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('This browser can’t record video. Try the latest Chrome, Edge, or Safari.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create a drawing canvas.');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, OUT_W, OUT_H);

  const mimeType = pickMimeType();
  const stream = canvas.captureStream(FPS);
  const recorder = new MediaRecorder(
    stream,
    mimeType ? { mimeType, videoBitsPerSecond: BITRATE_BPS } : { videoBitsPerSecond: BITRATE_BPS },
  );
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const finished = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' }));
  });
  recorder.start();

  // Progress denominator: photos use perPhotoSeconds, videos use their length.
  const photoMs = Math.round(perPhotoSeconds * 1000);
  const totalMs =
    items.reduce((sum, it) => sum + (it.type === 'photo' ? photoMs : it.durationMs ?? 0), 0) || 1;
  let doneMs = 0;
  const report = (within: number) => onProgress(Math.min(0.99, (doneMs + within) / totalMs));

  try {
    for (const item of items) {
      if (item.type === 'photo') {
        const bmp = await loadBitmap(item.uri);
        await holdFrame(
          () => {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, OUT_W, OUT_H);
            drawCover(ctx, bmp);
          },
          photoMs,
          report,
        );
        bmp.close?.();
        doneMs += photoMs;
      } else {
        const playedMs = await playVideo(ctx, item.uri, report);
        doneMs += playedMs;
      }
    }
  } finally {
    recorder.stop();
  }

  const blob = await finished;
  onProgress(1);
  return { uri: URL.createObjectURL(blob) };
}

/** Trigger a browser download of the rendered reel. */
export async function saveReel(uri: string): Promise<void> {
  const blob = await (await fetch(uri)).blob();
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = `reel-${Date.now()}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}
