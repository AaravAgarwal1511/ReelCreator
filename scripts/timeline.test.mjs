// Run with:  node --experimental-strip-types --test scripts/timeline.test.mjs
// Pure-logic tests for the reel timeline. No Expo/React Native required.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MIN_PHOTO_SECONDS,
  TARGET_SECONDS,
  perPhotoSeconds,
  summarize,
  videoSeconds,
} from '../src/lib/timeline.ts';

const photo = (id) => ({ id, uri: `file:///p${id}.jpg`, type: 'photo' });
const video = (id, sec) => ({ id, uri: `file:///v${id}.mp4`, type: 'video', durationMs: sec * 1000 });

test('auto-fit: photos only fill exactly 90s', () => {
  const items = [photo('1'), photo('2'), photo('3')];
  const s = summarize(items, 'auto', 3);
  assert.equal(s.perPhotoSeconds, 30);
  assert.equal(s.totalSeconds, TARGET_SECONDS);
  assert.equal(s.overTarget, false);
});

test('auto-fit: mixed media sums to 90s (videos untouched)', () => {
  const items = [video('v', 30), photo('1'), photo('2'), photo('3')];
  assert.equal(videoSeconds(items), 30);
  const s = summarize(items, 'auto', 5);
  // remaining 60s across 3 photos = 20s each
  assert.equal(s.perPhotoSeconds, 20);
  assert.equal(s.totalSeconds, TARGET_SECONDS);
  assert.equal(s.overTarget, false);
});

test('manual: every photo uses the typed duration; total can exceed 90', () => {
  const items = [photo('1'), photo('2'), photo('3'), photo('4')];
  const s = summarize(items, 'manual', 25);
  assert.equal(s.perPhotoSeconds, 25);
  assert.equal(s.totalSeconds, 100);
  assert.equal(s.overTarget, true);
});

test('manual: respects the minimum photo duration', () => {
  const items = [photo('1')];
  const s = summarize(items, 'manual', 0.1);
  assert.equal(s.perPhotoSeconds, MIN_PHOTO_SECONDS);
});

test('videos alone exceed target -> warning flag + min photo duration', () => {
  const items = [video('v', 95), photo('1'), photo('2')];
  const s = summarize(items, 'auto', 3);
  assert.equal(s.videosFillTarget, true);
  assert.equal(s.perPhotoSeconds, MIN_PHOTO_SECONDS);
  assert.ok(s.totalSeconds > TARGET_SECONDS);
  assert.equal(s.overTarget, true);
});

test('no photos: total equals the videos length', () => {
  const items = [video('a', 20), video('b', 15)];
  const s = summarize(items, 'auto', 3);
  assert.equal(s.photoCount, 0);
  assert.equal(s.perPhotoSeconds, 0);
  assert.equal(s.totalSeconds, 35);
  assert.equal(s.overTarget, false);
});

test('perPhotoSeconds returns 0 when there are no photos', () => {
  assert.equal(perPhotoSeconds([video('a', 10)], 'auto', 3), 0);
});
