import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, spacing } from '@/lib/colors';
import {
  formatClock,
  formatSeconds,
  MIN_PHOTO_SECONDS,
  TARGET_SECONDS,
  type TimelineSummary,
  type TimingMode,
} from '@/lib/timeline';

type Props = {
  mode: TimingMode;
  manualSeconds: number;
  summary: TimelineSummary;
  onSetMode: (mode: TimingMode) => void;
  onSetManualSeconds: (seconds: number) => void;
};

export function TimingControls({
  mode,
  manualSeconds,
  summary,
  onSetMode,
  onSetManualSeconds,
}: Props) {
  const step = (delta: number) =>
    onSetManualSeconds(
      Math.max(MIN_PHOTO_SECONDS, Math.round((manualSeconds + delta) * 10) / 10),
    );

  const hasPhotos = summary.photoCount > 0;
  const overTarget = summary.overTarget;

  return (
    <View style={styles.card}>
      {/* Mode selector */}
      <View style={styles.segment}>
        <Pressable
          onPress={() => onSetMode('auto')}
          style={[styles.segmentItem, mode === 'auto' && styles.segmentActive]}>
          <Text style={[styles.segmentText, mode === 'auto' && styles.segmentTextActive]}>
            Auto-fit to 90s
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onSetMode('manual')}
          style={[styles.segmentItem, mode === 'manual' && styles.segmentActive]}>
          <Text style={[styles.segmentText, mode === 'manual' && styles.segmentTextActive]}>
            Set duration
          </Text>
        </Pressable>
      </View>

      {mode === 'auto' ? (
        <Text style={styles.help}>
          {hasPhotos
            ? `Each photo is shown for ${formatSeconds(summary.perPhotoSeconds)} so the reel fills 90 seconds.`
            : 'Add some photos and they will be timed automatically.'}
        </Text>
      ) : (
        <View style={styles.manualRow}>
          <Text style={styles.manualLabel}>Seconds per photo</Text>
          <View style={styles.stepper}>
            <Pressable style={styles.stepBtn} onPress={() => step(-0.5)} hitSlop={6}>
              <Text style={styles.stepText}>–</Text>
            </Pressable>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={String(manualSeconds)}
              onChangeText={(t) => {
                const n = parseFloat(t.replace(',', '.'));
                onSetManualSeconds(Number.isFinite(n) ? n : 0);
              }}
              selectTextOnFocus
            />
            <Pressable style={styles.stepBtn} onPress={() => step(0.5)} hitSlop={6}>
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Live total */}
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Reel length</Text>
        <Text
          style={[
            styles.totalValue,
            { color: overTarget ? colors.warn : colors.success },
          ]}>
          {formatClock(summary.totalSeconds)} / {formatClock(TARGET_SECONDS)}
        </Text>
      </View>

      {summary.videosFillTarget && (
        <Text style={styles.warn}>
          ⚠ Your videos alone are already {formatClock(summary.videoSeconds)}. Photos are shown for
          the minimum {formatSeconds(MIN_PHOTO_SECONDS)} and the reel will run longer than 90s.
        </Text>
      )}
      {!summary.videosFillTarget && overTarget && (
        <Text style={styles.warn}>
          ⚠ This is longer than 90 seconds. Lower the seconds per photo or remove an item to fit.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentActive: { backgroundColor: colors.accent },
  segmentText: { color: colors.textMuted, fontWeight: '700', fontSize: 14 },
  segmentTextActive: { color: '#FFFFFF' },
  help: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  manualLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: colors.text, fontSize: 22, fontWeight: '700' },
  input: {
    minWidth: 64,
    textAlign: 'center',
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    backgroundColor: colors.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  totalValue: { fontSize: 18, fontWeight: '800' },
  warn: { color: colors.warn, fontSize: 13, lineHeight: 18 },
});
