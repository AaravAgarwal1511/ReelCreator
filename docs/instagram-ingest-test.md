# Instagram ingest validation (do this before building the encoder)

**Why:** The native encoder we're building (Part B) will output a silent 1080×1920 H.264 MP4. Before
sinking days into the Kotlin/MediaCodec pipeline, we confirm Instagram actually accepts that exact
spec as a Reel — and critically, **whether a truly silent file works or whether Instagram needs a
silent audio track present**. The answer becomes a constant in the encoder (`withSilentAudio`).

## 1. Generate the test clips (on the Mac)

```bash
brew install ffmpeg     # one-time, if not already installed
./scripts/make-test-reel.sh
```

This produces two files in `test-output/`, both **90s, 1080×1920, 30fps, H.264 High@4.0, ~8 Mbps**:

| File | Audio |
| --- | --- |
| `test-reel-silent.mp4` | none (no audio track at all) |
| `test-reel-silentaudio.mp4` | a silent AAC stereo track |

The script prints `ffprobe` output — confirm each shows `duration≈90`, `1920×1080` (portrait),
`h264`, and the expected audio (none vs `aac`).

## 2. Get them onto her phone (Android)

Pick whichever is easiest: USB file copy, Google Drive/Photos upload then download, or email to
yourself. Save both into the device gallery.

## 3. Test each file in Instagram

Do this for **`test-reel-silent.mp4` first**, then `test-reel-silentaudio.mp4`:

1. Instagram → **+** → **Reel**.
2. Add from gallery → pick the test clip.
3. Check on the editor timeline:
   - [ ] It loads without an error/"unsupported format".
   - [ ] The **full ~90 seconds** is there (scrub to the end; the labels count PHOTO 1→5 then VIDEO).
   - [ ] Framing is correct **9:16, not cropped/letterboxed weirdly**.
   - [ ] No audio glitch/warning.
4. Tap **Add audio / Music**, pick any trending song.
   - [ ] The song attaches and plays over the clip normally.
5. Post to **Close Friends** or save as **Draft** (don't need to publish publicly).
   - [ ] It uploads and the published/draft reel plays the full length with the song.

## 4. Record the result here

Fill this in and tell me the outcome — it decides the encoder settings:

- `test-reel-silent.mp4` (no audio track): **works? Y / N** — notes:
- `test-reel-silentaudio.mp4` (silent audio track): **works? Y / N** — notes:
- Any spec Instagram complained about (length cap, resolution, fps)?
- **Decision:** encoder will `withSilentAudio = <true if only the silent-audio file worked, else false>`.

> Most likely outcome: both work and `withSilentAudio = false` (simplest). But if the truly-silent
> file is rejected or behaves oddly, we set `withSilentAudio = true` and mux a silent AAC track.
