# ReelCreator

**An Android app that turns a pile of vacation photos and videos into a single 90-second, Instagram-ready reel — with photo durations solved for you instead of dragged by hand.**

Built with Expo SDK 56 / React Native 0.85, with a hand-written native encoder (MediaCodec + OpenGL ES) doing the video work on-device. No FFmpeg, no server, no upload.

---

## Why this exists

My mom and I got back from a cruise with the usual haul: a few hundred photos and a scattering of short clips, all sitting in a camera roll doing nothing.

She got into Instagram right after that trip, and specifically into reels — the kind that cycle through photos in time with a song. She loved making them. What she did not love was the part where you have to tell the app how long each photo stays on screen.

That step is genuinely bad. In every editor I watched her use, per-photo duration is a drag handle on a timeline, and it is *per photo*. Forty photos means forty drags. Get one wrong and the reel runs past the end of the song, so you go back and shave a fraction of a second off every single one. She'd finish a reel and it would be forty seconds too long, and the only fix was to redo the tedious part. I watched her give up on a reel twice.

The frustrating thing is that it's arithmetic. If the song is 90 seconds and the videos take up 22 of them, then 34 photos get 2 seconds each. That's a division problem, and a computer should be doing it.

So that's the whole app:

- **You never set forty durations.** You set zero, and the reel comes out exactly 90 seconds. Or you set *one* number — "3 seconds each" — and the screen tells you live what the total will be.
- **Videos are never touched.** They keep their original length. Only photos flex to absorb the remaining time, which is what people actually mean when they say "make it fit."
- **The reel exports silent, on purpose.** You add the song in Instagram, from the trending-audio picker, the normal way.

That last decision surprises people, so it's worth stating plainly: **it's deliberate, not a missing feature.** Instagram has no public API for its trending-music catalog and no legitimate way to download a track's audio. More importantly, a song baked into the video file gets classified as "original audio" on upload — which forfeits the trending-audio placement that is the entire reason to use a trending song. Exporting silent and attaching the track inside Instagram is not the workaround; it's the correct path. The app's job is to hand Instagram a perfectly-timed 90-second canvas and get out of the way.

---

## The flow

Four screens, one linear path:

| # | Screen | What happens |
|---|--------|--------------|
| 1 | **Home** (`index.tsx`) | Explains the flow, entry point. |
| 2 | **Select** (`select.tsx`) | Multi-select photos and videos from the gallery. |
| 3 | **Arrange & timing** (`arrange.tsx`) | Reorder with ↑ ↓, delete, choose auto-fit or a manual per-photo duration. Live total and over-length warnings. |
| 4 | **Create reel** (`render.tsx`) | Encode with a progress bar, preview the result, save to a **ReelCreator** album. |

---

## Architecture

```mermaid
flowchart TD
    subgraph JS["TypeScript / React Native"]
        UI["expo-router screens<br/>index → select → arrange → render"]
        Store["zustand store<br/>items · mode · manualSeconds"]
        Timeline["timeline.ts<br/>pure duration math · unit tested"]
        Render["render.ts<br/>platform-resolved backend"]
        UI <--> Store
        Store --> Timeline
        Timeline --> Render
    end

    subgraph Native["modules/reel-encoder — Kotlin (Android)"]
        Module["ReelEncoderModule<br/>AsyncFunction + onProgress events"]
        Encoder["ReelVideoEncoder<br/>orchestrates the timeline"]
        GL["EglCore · TexturedQuad · VideoFrameProgram<br/>OpenGL ES compositing"]
        Codec["MediaCodec H.264 encoder<br/>+ MediaMuxer"]
        Module --> Encoder --> GL --> Codec
    end

    subgraph Web["Web fallback"]
        Canvas["render.web.ts<br/>&lt;canvas&gt; + MediaRecorder"]
    end

    Render -->|native| Module
    Render -.->|web| Canvas
    Codec --> Out["silent MP4<br/>1080×1920 · 30fps · 8 Mbps"]
    Canvas --> Out
    Out --> IG["Gallery → Instagram → trending audio"]
```

### Layer 1 — State and timing math (pure TypeScript)

The core insight of the app is a small amount of arithmetic, so it lives in one **side-effect-free module** (`src/lib/timeline.ts`) with no Expo or React imports. That's what makes it testable under plain Node with no simulator:

```
V = Σ video durations          (never modified)
P = photo count
T = 90s                        (TARGET_SECONDS)

auto mode:    perPhoto = max(MIN_PHOTO_SECONDS, (T − V) / P)   → total ≈ 90s
manual mode:  perPhoto = max(MIN_PHOTO_SECONDS, userValue)     → total = V + P·perPhoto
```

`summarize()` returns everything the UI needs in one object — total length, per-photo seconds, plus the `overTarget` and `videosFillTarget` flags that drive the warning copy. The over-target check carries a small epsilon so floating-point noise at exactly 90.0000001s doesn't trip a false warning. The degenerate case where videos alone already exceed 90 seconds is handled explicitly: photos collapse to the 0.5s floor and the UI explains that the reel will run long, because trimming the user's videos without asking would be the wrong call.

App state is a single [zustand](https://github.com/pmndrs/zustand) store (`src/lib/store.ts`) holding the ordered item list, the timing mode, and the manual value. Selection de-dupes by asset id, and reordering is an immutable swap. The store holds no derived values — every duration on screen is computed from `timeline.ts` at render time, so there is exactly one source of truth for the math.

### Layer 2 — The native encoder (`modules/reel-encoder`)

This is where the real work is. It's a **local Expo module** written in Kotlin, autolinked into the build, exposing one async function to JS:

```ts
renderReel(frames: EncoderFrame[], opts: EncoderOptions, onProgress: (p: number) => void)
```

Photos and videos interleave into **one continuous H.264 stream with no concat step**, by routing everything through a single surface-input `MediaCodec` encoder:

- **Photos** — decoded to a `Bitmap`, cover-cropped to 1080×1920, uploaded once as a 2D GL texture (`TexturedQuad.kt`), and drawn for exactly as many frames as their duration requires. Timestamps are stamped with `eglPresentationTimeANDROID`, so durations are **frame-accurate** — the arithmetic on the arrange screen is the arithmetic in the output file.
- **Videos** — decoded by a second `MediaCodec` into a `SurfaceTexture`, then each frame is re-drawn onto the encoder surface through an external-OES shader (`VideoFrameProgram.kt`, `DecodeOutputSurface.kt`) that applies cover-crop and display rotation from the track metadata. Original frame timing is preserved exactly; audio tracks are dropped.
- **Timestamps** accumulate continuously across every item, so what `MediaMuxer` receives is strictly monotonic and the segment boundaries are invisible in playback.

Progress streams back to JS as `onProgress` events; `AsyncFunction` runs off the JS thread, so the blocking encode never touches the UI. Output tunables (`OUT_W/H`, `FPS`, `BITRATE_BPS`, `WITH_SILENT_AUDIO`) are constants at the top of `src/lib/render.ts` — the JS side owns the format decision, the Kotlin side just executes it.

**Why not FFmpeg?** The obvious move here is FFmpegKit, and the original build used it. FFmpegKit was retired in 2025 and its Android binaries were pulled from Maven Central — every React Native wrapper still resolves to dead coordinates. The options were to vendor unofficial `.aar` files of uncertain provenance, or to write the ~1,100 lines of Kotlin that do exactly this job and nothing more. The native path won on two counts: the build works from a clean clone with zero manual setup, and there's no third-party retirement that can break it again. FFmpeg is gone from the app entirely. (`scripts/make-test-reel.sh` shells out to *desktop* ffmpeg for fixture generation only — not part of the build.)

### Layer 3 — Platform resolution

Metro's platform-extension resolution is used as the seam between backends. Two files, one interface:

| Module | Native (`.ts`) | Web (`.web.ts`) |
|---|---|---|
| `render` | MediaCodec via the native module → save to gallery | `<canvas>` + `MediaRecorder` → browser download |
| `media-meta` | Durations come from `expo-image-picker` (pass-through) | Probes durations via a hidden `<video>` |
| `ReelEncoderModule` | Kotlin `requireNativeModule` | Throws with a clear message |

Both render backends export the same `renderReel` / `saveReel` / `SAVE_LABEL` / `SAVE_SUCCESS` surface, so **every screen is shared and no component contains a platform check.** The web path draws each frame to a 1080×1920 canvas and captures it with `MediaRecorder`, preferring MP4/H.264 and falling back to WebM. It records in real time — a 90s reel takes 90s — which is exactly why the native encoder exists.

### Project layout

```
src/
  app/                  # expo-router screens (typed routes)
    _layout.tsx         #   stack navigator
    index.tsx  select.tsx  arrange.tsx  render.tsx
  components/
    MediaTile.tsx       # one row of the arrange list
    TimingControls.tsx  # auto/manual toggle, live total, warnings
  lib/
    timeline.ts         # pure duration math — unit tested
    store.ts            # zustand store
    render.ts / .web.ts # platform-resolved render backends
    media-meta.ts / .web.ts
    colors.ts
modules/
  reel-encoder/         # local native module
    index.ts            #   renderReel(frames, opts, onProgress)
    src/*.types.ts      #   shared TS contract
    android/.../        #   Kotlin: MediaCodec · EGL · MediaMuxer
scripts/
  timeline.test.mjs     # unit tests (node --test)
  make-test-reel.sh     # desktop-ffmpeg fixtures for the ingest test
docs/
  instagram-ingest-test.md   # validating the output spec against Instagram
```

---

## Running it

**Requires a development build or APK — this cannot run in Expo Go**, because of the native module. `android/` is generated at build time (CNG workflow) and is not committed.

```bash
npm install

# A — local dev build (needs Android SDK + device/emulator)
npm run android

# B — cloud build to a shareable APK  ← how it got onto my mom's phone
npm install -g eas-cli && eas login
eas build --platform android --profile preview

# C — browser, no install
npm run web
npm run build:web        # static export → dist/
```

Iterating on the Kotlin requires a rebuild — native changes aren't hot-reloaded. JS changes reload normally over the network against an installed dev build.

## Verifying

```bash
npm run test        # timing math: auto-fit, manual, and the 90s edge cases
npm run typecheck   # tsc --noEmit
npm run lint
```

`docs/instagram-ingest-test.md` is a one-time manual check that Instagram ingests the output spec cleanly, and determines whether a silent AAC track is needed (the `WITH_SILENT_AUDIO` flag in `render.ts`, currently `false`).

## Known limitations

- **Android only.** iOS would need an `AVAssetWriter` implementation behind the same module interface — the JS side wouldn't change.
- **MediaCodec behavior is device-specific.** H.264 at 1080×1920 should be validated on the actual target device; the encoder is deliberately isolated in one module so a fix is local.
- **Encode time** is roughly 1–3 minutes for a 90s reel on a mid-range phone. A progress bar and `expo-keep-awake` cover the wait.
- **Exotic photo formats** may not decode — Android galleries generally hand back JPEG, which is fine.
- **Video rotation** comes from track metadata; an unusual source could come out rotated, fixable with a sign flip in `DecodeOutputSurface.buildModelMatrix`.

## License

MIT — see [LICENSE](./LICENSE).
