import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MediaTile } from '@/components/MediaTile';
import { TimingControls } from '@/components/TimingControls';
import { colors, spacing } from '@/lib/colors';
import { useReelStore } from '@/lib/store';
import { summarize, type MediaItem } from '@/lib/timeline';

export default function ArrangeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const items = useReelStore((s) => s.items);
  const mode = useReelStore((s) => s.mode);
  const manualSeconds = useReelStore((s) => s.manualSeconds);
  const moveUp = useReelStore((s) => s.moveUp);
  const moveDown = useReelStore((s) => s.moveDown);
  const removeItem = useReelStore((s) => s.removeItem);
  const setMode = useReelStore((s) => s.setMode);
  const setManualSeconds = useReelStore((s) => s.setManualSeconds);

  const summary = summarize(items, mode, manualSeconds);

  const renderItem = useCallback(
    ({ item, index }: { item: MediaItem; index: number }) => (
      <MediaTile
        item={item}
        index={index}
        total={items.length}
        durationSeconds={
          item.type === 'video' ? (item.durationMs ?? 0) / 1000 : summary.perPhotoSeconds
        }
        onMoveUp={() => moveUp(item.id)}
        onMoveDown={() => moveDown(item.id)}
        onRemove={() => removeItem(item.id)}
      />
    ),
    [items.length, summary.perPhotoSeconds, moveUp, moveDown, removeItem],
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <TimingControls
              mode={mode}
              manualSeconds={manualSeconds}
              summary={summary}
              onSetMode={setMode}
              onSetManualSeconds={setManualSeconds}
            />
            <Text style={styles.sectionTitle}>Order ({items.length})</Text>
            <Text style={styles.sectionHint}>Use ↑ ↓ to reorder. Videos keep their length.</Text>
          </View>
        }
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        <Pressable
          style={[styles.cta, items.length === 0 && styles.ctaDisabled]}
          disabled={items.length === 0}
          onPress={() => router.push('/render')}>
          <Text style={styles.ctaText}>Create reel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.md, gap: spacing.sm },
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    marginTop: spacing.sm,
  },
  sectionHint: { color: colors.textMuted, fontSize: 13 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  cta: {
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  ctaDisabled: { opacity: 0.4 },
  ctaText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
});
