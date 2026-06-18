import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/lib/colors';
import { renderReel, saveReel, SAVE_LABEL, SAVE_SUCCESS } from '@/lib/render';
import { useReelStore } from '@/lib/store';
import { formatClock, summarize } from '@/lib/timeline';

type Status = 'rendering' | 'done' | 'error';

export default function RenderScreen() {
  useKeepAwake();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const items = useReelStore((s) => s.items);
  const mode = useReelStore((s) => s.mode);
  const manualSeconds = useReelStore((s) => s.manualSeconds);
  const reset = useReelStore((s) => s.reset);

  const summary = summarize(items, mode, manualSeconds);

  const [status, setStatus] = useState<Status>('rendering');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [outputUri, setOutputUri] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const player = useVideoPlayer(outputUri, (p) => {
    p.loop = true;
  });

  const start = useCallback(async () => {
    setStatus('rendering');
    setProgress(0);
    setError(null);
    setSaved(false);
    setOutputUri(null);
    try {
      const { uri } = await renderReel(
        items,
        summary.perPhotoSeconds,
        summary.totalSeconds,
        setProgress,
      );
      setOutputUri(uri);
      setStatus('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong while creating the reel.');
      setStatus('error');
    }
  }, [items, summary.perPhotoSeconds, summary.totalSeconds]);

  // Kick off the render once when the screen opens.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  const onSave = useCallback(async () => {
    if (!outputUri) return;
    try {
      await saveReel(outputUri);
      setSaved(true);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : 'Please try again.');
    }
  }, [outputUri]);

  const makeAnother = useCallback(() => {
    reset();
    router.replace('/');
  }, [reset, router]);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {status === 'rendering' && (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.bigText}>Creating your reel…</Text>
            <Text style={styles.muted}>
              Stitching {items.length} item{items.length === 1 ? '' : 's'} into a{' '}
              {formatClock(summary.totalSeconds)} video. Keep the app open.
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
            <Text style={styles.muted}>{Math.round(progress * 100)}%</Text>
          </View>
        )}

        {status === 'error' && (
          <View style={styles.center}>
            <Text style={styles.errEmoji}>😕</Text>
            <Text style={styles.bigText}>Couldn’t create the reel</Text>
            <Text style={styles.errText}>{error}</Text>
            <Pressable style={styles.cta} onPress={start}>
              <Text style={styles.ctaText}>Try again</Text>
            </Pressable>
            <Pressable onPress={() => router.back()}>
              <Text style={styles.link}>Go back</Text>
            </Pressable>
          </View>
        )}

        {status === 'done' && outputUri && (
          <View style={styles.doneWrap}>
            <View style={styles.preview}>
              <VideoView
                player={player}
                style={styles.video}
                contentFit="contain"
                nativeControls
              />
            </View>
            <Text style={styles.doneTitle}>Your reel is ready 🎉</Text>
            <Text style={styles.muted}>
              {formatClock(summary.totalSeconds)} · silent · ready for Instagram
            </Text>

            {saved ? (
              <View style={styles.savedBox}>
                <Text style={styles.savedTitle}>{SAVE_SUCCESS.title}</Text>
                <Text style={styles.savedText}>{SAVE_SUCCESS.body}</Text>
              </View>
            ) : (
              <Pressable style={styles.cta} onPress={onSave}>
                <Text style={styles.ctaText}>{SAVE_LABEL}</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>

      {status === 'done' && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable style={styles.secondary} onPress={makeAnother}>
            <Text style={styles.secondaryText}>Make another reel</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, flexGrow: 1, justifyContent: 'center' },
  center: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  bigText: { color: colors.text, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  muted: { color: colors.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  progressTrack: {
    width: '100%',
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  progressFill: { height: '100%', backgroundColor: colors.accent, borderRadius: 5 },
  errEmoji: { fontSize: 48 },
  errText: {
    color: colors.danger,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  link: { color: colors.accent, fontSize: 15, fontWeight: '700', marginTop: spacing.sm },
  doneWrap: { gap: spacing.md, alignItems: 'center' },
  preview: {
    width: '100%',
    aspectRatio: 9 / 16,
    maxHeight: 460,
    alignSelf: 'center',
    backgroundColor: '#000000',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  video: { width: '100%', height: '100%' },
  doneTitle: { color: colors.text, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  savedBox: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.success,
    gap: spacing.xs,
  },
  savedTitle: { color: colors.success, fontSize: 16, fontWeight: '800' },
  savedText: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  cta: {
    backgroundColor: colors.accent,
    paddingVertical: 16,
    paddingHorizontal: spacing.xl,
    borderRadius: 16,
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  ctaText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  secondary: {
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  secondaryText: { color: colors.text, fontSize: 16, fontWeight: '700' },
});
