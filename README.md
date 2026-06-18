# ReelCreator

An Expo (Android) app that builds a **90-second Instagram-style reel** from a mix of photos and
videos — and **times the photos automatically** so the whole thing fits 90 seconds. No more
hand-adjusting how long each photo stays on screen.

## What it does

1. **Pick** photos and videos from the gallery (multi-select, any order, reorder with ↑ ↓).
2. **Videos are never touched** — they play at their full, original length.
3. **Photos are auto-timed** to fill whatever time is left so the reel is exactly **90 seconds**.
   - Or switch to **“Set duration”** and give *one* number that every photo uses. The screen shows
     the live total length and warns if it goes over 90s.
4. **Render** to a single silent MP4 (1080×1920, 30 fps) and **save it to the gallery**.
5. **Add the song in Instagram.** The reel is exported silent on purpose — open Instagram, create a
   reel from the saved video, and add your trending song the normal way. (That’s also the *only*
   way to keep Instagram’s trending-audio reach; baking a copyrighted track into the file would get
   tagged as “original audio”.)

> Why not pull the trending song into the app automatically? Instagram has no public API for its
> trending-music catalog or for downloading a song’s audio, so no app can do that legitimately.
> Timing the reel to 90s and adding the song inside Instagram is the realistic, correct workflow.

## Project layout

```
src/
  app/                 # Expo Router screens (the 4-step flow)
    _layout.tsx        #   stack navigator
    index.tsx          #   1. Home
    select.tsx         #   2. Pick photos & videos
    arrange.tsx        #   3. Reorder + timing controls + live total
    render.tsx         #   4. Render, preview, save
  components/
    MediaTile.tsx      # one row in the arrange list
    TimingControls.tsx # auto-fit / set-duration + total + warnings
  lib/
    timeline.ts        # pure duration math (auto-fit / manual / 90s) — unit tested
    store.ts           # zustand store (items, mode, secondsPerPhoto)
    render.ts          # picks the render backend, maps items -> frames, saves to gallery
    colors.ts          # palette
modules/
  reel-encoder/        # local native module: on-device MediaCodec encoder (default backend)
    index.ts           #   renderReel(frames, opts, onProgress)
    android/.../        #   Kotlin: MediaCodec + EGL textured quad + MediaMuxer
docs/instagram-ingest-test.md  # Part A: validate Instagram accepts the output spec
scripts/make-test-reel.sh      # Part A: generate the two test clips (desktop ffmpeg)
scripts/timeline.test.mjs      # unit tests (Node built-in test runner)
```

## Rendering backend (no FFmpeg needed)

The reel is encoded **on-device by a local native module** (`modules/reel-encoder`) using
Android's **MediaCodec/MediaMuxer** + a tiny EGL/GL pipeline — **no FFmpeg, no Maven binaries, no
manual setup**. The build works out of the box.

> **Why not FFmpeg?** FFmpegKit was retired in 2025 and its Android binaries were pulled from Maven
> Central (every RN fork still points at the dead coordinates). Rather than babysit unofficial
> `.aar` files, the encoder is now native — FFmpeg has been removed from the app entirely.
> (`scripts/make-test-reel.sh` uses *desktop* ffmpeg only, for the Part A validation; it's not part
> of the app build.)

**Status:** the native encoder handles **both photos and videos**. Photos are auto-timed and videos
play at their full original length; everything is encoded into one continuous silent stream.

**Before relying on it,** run the quick [Instagram-ingest test](./docs/instagram-ingest-test.md)
once — it confirms Instagram accepts the output spec and whether a silent audio track is needed
(the `WITH_SILENT_AUDIO` constant in `render.ts`).

## Requirements

- Node 18+ (Node 22 used here), a free **Expo account** for cloud builds (`eas`).
- **Cannot run in Expo Go** — it uses native modules. You need a **development build** or an **APK**.

## Run it

```bash
npm install

# Option A — local dev build (device/emulator + Android SDK installed)
npm run android          # = expo run:android  (prebuilds, compiles, installs)

# Option B — cloud build to a shareable APK (recommended for putting it on Mom's phone)
npm install -g eas-cli
eas login
eas build --platform android --profile preview   # -> download the APK, tap to install

# Option C — run it as a website (no install)
npm run web              # dev server at http://localhost:8081
npm run build:web        # static export -> dist/  (host anywhere, e.g. `npx serve dist`)
```

## Web version

The same app also runs in the browser. Because the native MediaCodec encoder doesn't exist on the
web, the web build uses a different render path (`src/lib/render.web.ts`): each frame is drawn onto a
1080×1920 `<canvas>` and captured with **MediaRecorder** — photos cover-cropped, videos letterboxed
and played through a hidden `<video>` (the browser applies their rotation, just like the Android
decoder). Instead of "Save to gallery" the finished reel gets a **Download** button. Notes:

- Recording is **real-time** (a 90s reel takes ~90s) — keep the tab focused.
- Output is **MP4/H.264** where the browser supports it (recent Chrome/Edge/Safari), otherwise WebM;
  for Instagram, prefer a browser that produces MP4.
- Metro resolves `render.web.ts` for web and `render.ts` (native MediaCodec) for Android
  automatically; the screens are shared.

`app.json` already configures the Android package id, media permissions, and `minSdkVersion 24`;
the `reel-encoder` module autolinks automatically. `android/` is generated on build (managed/CNG
workflow), so it isn’t committed.

> **Iterating on the Kotlin** (native changes aren't hot-reloaded): with a local Android SDK use
> `npm run android`; otherwise `eas build -p android --profile development` → install the dev build
> → reload JS over the network.

## Develop / verify

```bash
npm run test        # unit tests for the timing math (auto-fit, manual, 90s edge cases)
npm run typecheck   # tsc --noEmit
npm run lint
```

## How the timing math works (`src/lib/timeline.ts`)

- `V` = total seconds of all videos (their durations are never changed).
- `P` = number of photos. Target `T` = 90s.
- **Auto-fit:** each photo = `(T − V) / P`, clamped to ≥ 0.5s, so total = 90s.
- **Manual:** every photo uses your number; total = `V + P·x` (may differ from 90s; shown live).
- **Edge cases:** if videos alone already ≥ 90s, photos drop to the 0.5s minimum and a warning
  explains the reel will run long (videos are never trimmed).

## Rendering (`modules/reel-encoder` + `src/lib/render.ts`)

`render.ts` maps the ordered items to `EncoderFrame[]` and calls the native module. Everything is
drawn onto one MediaCodec **surface-input H.264 encoder**, so photos and videos interleave into a
single continuous stream with no separate concat step:

- **Photos** are cover-cropped to 1080×1920 on the CPU, uploaded once as a 2D GL texture, and drawn
  for exactly the number of frames their duration needs — timestamps set via
  `eglPresentationTimeANDROID`, so durations are frame-accurate.
- **Videos** are decoded by a MediaCodec decoder into a `SurfaceTexture`, then each frame is drawn
  (cover-cropped + display-rotated via an external-OES GL program) onto the encoder surface,
  **preserving the clip's original frame timing** (videos are never re-timed or trimmed). Video
  audio is dropped — the reel stays silent so the trending song can be added in Instagram.

Presentation timestamps accumulate continuously across all items so the muxed stream is strictly
monotonic. `MediaMuxer` writes the **silent** MP4 (30 fps, ~8 Mbps); `render.ts` then saves it to a
**ReelCreator** album via `expo-media-library`. Tunables live at the top of `render.ts` (`OUT_W/H`,
`FPS`, `BITRATE_BPS`, and `WITH_SILENT_AUDIO`).

## Known limitations

- **Android only** (as chosen). iOS would need an `AVAssetWriter` implementation of the module.
- **Video display rotation** is applied from the track's rotation metadata; if a clip from an unusual
  source comes out rotated, the sign is a one-line tweak in `DecodeOutputSurface.buildModelMatrix`.
- **HEIC photos**: most Android galleries return JPEG, which works; exotic formats may not decode.
- **Encode time**: a 90s reel can take ~1–3 min on a mid-range phone; a progress bar and keep-awake
  are shown while it works.
- **MediaCodec is device-specific** — expect to validate H.264 1080×1920 on the actual target phone
  (the encoder is isolated in one module if a tweak is needed).
