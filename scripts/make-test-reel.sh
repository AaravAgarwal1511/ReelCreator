#!/usr/bin/env bash
#
# make-test-reel.sh — generate two 90s test reels to validate what Instagram
# accepts as a reel, BEFORE we build the native Android encoder.
#
# Uses DESKTOP ffmpeg (unaffected by the 2025 FFmpegKit mobile retirement).
# Install once if missing:  brew install ffmpeg
#
# Output (git-ignored), both 1080x1920 / 30fps / H.264 High@4.0 / ~8 Mbps:
#   test-output/test-reel-silent.mp4       -> no audio track at all (-an)
#   test-output/test-reel-silentaudio.mp4  -> a silent AAC stereo track muxed in
#
# Structure mimics a real reel: 5 static "photo" segments (15s each) + 1 moving
# "video" segment (15s) = 90s. Test BOTH files on the phone; whichever Instagram
# accepts cleanly tells us whether the encoder must mux a silent audio track.
set -euo pipefail

cd "$(dirname "$0")/.."
OUT="test-output"
mkdir -p "$OUT"

W=1080; H=1920; FPS=30
PHOTO_SECS=15            # 5 photos * 15s = 75s
VIDEO_SECS=15           # + 1 video * 15s   = 90s total
COLORS=(0x1E2A78 0x7A1E78 0x1E7855 0x78551E 0x781E2A)

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "ERROR: ffmpeg not found. Install it once with:  brew install ffmpeg" >&2
  exit 1
fi

# Optional on-screen labels (helps verify order + full 90s on the phone).
# Needs BOTH a font file AND a drawtext-enabled ffmpeg build; skip gracefully otherwise.
FONT=""
if ffmpeg -hide_banner -filters 2>/dev/null | grep -q ' drawtext '; then
  for f in "/System/Library/Fonts/Supplemental/Arial.ttf" "/Library/Fonts/Arial.ttf"; do
    [ -f "$f" ] && FONT="$f" && break
  done
fi
[ -z "$FONT" ] && echo "(note: drawtext/font unavailable — generating without text labels)"
draw() { # $1 = label text
  if [ -n "$FONT" ]; then
    printf "drawtext=fontfile=%s:text='%s':fontcolor=white:fontsize=140:x=(w-text_w)/2:y=(h-text_h)/2," "$FONT" "$1"
  fi
}

inputs=(); filters=(); labels=(); idx=0
for c in "${COLORS[@]}"; do
  inputs+=(-f lavfi -i "color=c=${c}:s=${W}x${H}:d=${PHOTO_SECS}:r=${FPS}")
  filters+=("[${idx}:v]$(draw "PHOTO $((idx+1))")format=yuv420p,setsar=1[v${idx}]")
  labels+=("[v${idx}]"); idx=$((idx+1))
done
# moving "video" segment
inputs+=(-f lavfi -i "testsrc2=s=${W}x${H}:d=${VIDEO_SECS}:r=${FPS}")
filters+=("[${idx}:v]$(draw "VIDEO")format=yuv420p,setsar=1[v${idx}]")
labels+=("[v${idx}]"); idx=$((idx+1))

CONCAT="$(IFS=; echo "${labels[*]}")concat=n=${idx}:v=1:a=0,format=yuv420p[vout]"
FILTER="$(IFS=';'; echo "${filters[*]}");${CONCAT}"
VOPTS=(-map "[vout]" -c:v libx264 -profile:v high -level:v 4.0 -pix_fmt yuv420p -r ${FPS} -b:v 8000k -movflags +faststart)

echo "==> Rendering silent (no audio track)…"
ffmpeg -hide_banner -y "${inputs[@]}" -filter_complex "$FILTER" "${VOPTS[@]}" -an "$OUT/test-reel-silent.mp4"

echo "==> Rendering silent-audio (muxed silent AAC track)…"
AUDIO_IDX=$idx
ffmpeg -hide_banner -y "${inputs[@]}" \
  -f lavfi -i "anullsrc=channel_layout=stereo:sample_rate=44100" \
  -filter_complex "$FILTER" "${VOPTS[@]}" \
  -map "${AUDIO_IDX}:a" -c:a aac -b:a 128k -shortest \
  "$OUT/test-reel-silentaudio.mp4"

echo
echo "==> Done. Verifying:"
for f in "$OUT/test-reel-silent.mp4" "$OUT/test-reel-silentaudio.mp4"; do
  echo "--- $f"
  ffprobe -hide_banner -v error -show_entries format=duration:stream=codec_type,codec_name,width,height,profile,avg_frame_rate -of default=noprint_wrappers=1 "$f"
done
echo
echo "Next: copy both files to the phone and follow docs/instagram-ingest-test.md"
