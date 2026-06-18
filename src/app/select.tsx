import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/lib/colors';
import { fillVideoDurations } from '@/lib/media-meta';
import { useReelStore } from '@/lib/store';
import { formatSeconds, type MediaItem } from '@/lib/timeline';

export default function SelectScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const items = useReelStore((s) => s.items);
  const addItems = useReelStore((s) => s.addItems);
  const removeItem = useReelStore((s) => s.removeItem);

  const pick = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      orderedSelection: true,
      quality: 1,
    });
    if (result.canceled) return;

    const mapped: MediaItem[] = result.assets.map((a, idx) => ({
      id: a.assetId ?? `${a.uri}-${idx}`,
      uri: a.uri,
      type: a.type === 'video' ? 'video' : 'photo',
      width: a.width,
      height: a.height,
      durationMs: a.duration ?? undefined,
    }));
    // On web the picker may omit video durations; fill them in (no-op on native).
    addItems(await fillVideoDurations(mapped));
  }, [addItems]);

  const confirmRemove = useCallback(
    (id: string) => {
      Alert.alert('Remove this item?', undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => removeItem(id) },
      ]);
    },
    [removeItem],
  );

  const renderTile = useCallback(
    ({ item }: { item: MediaItem }) => (
      <Pressable style={styles.cell} onLongPress={() => confirmRemove(item.id)}>
        {item.type === 'video' ? (
          <View style={[styles.cellInner, styles.videoCell]}>
            <Text style={styles.play}>▶</Text>
            {item.durationMs ? (
              <Text style={styles.dur}>{formatSeconds(item.durationMs / 1000)}</Text>
            ) : null}
          </View>
        ) : (
          <Image source={{ uri: item.uri }} style={styles.cellInner} contentFit="cover" />
        )}
        <Pressable style={styles.removeDot} onPress={() => removeItem(item.id)} hitSlop={8}>
          <Text style={styles.removeDotText}>✕</Text>
        </Pressable>
      </Pressable>
    ),
    [confirmRemove, removeItem],
  );

  return (
    <View style={styles.container}>
      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>🖼️</Text>
          <Text style={styles.emptyTitle}>No media yet</Text>
          <Text style={styles.emptyText}>
            Choose the photos and videos you want in your reel. You can pick several at once and add
            more later.
          </Text>
          <Pressable style={styles.pickBtn} onPress={pick}>
            <Text style={styles.pickBtnText}>Pick photos & videos</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          renderItem={renderTile}
          numColumns={3}
          columnWrapperStyle={styles.column}
          contentContainerStyle={styles.grid}
          ListHeaderComponent={
            <View style={styles.headerRow}>
              <Text style={styles.count}>
                {items.length} item{items.length === 1 ? '' : 's'} selected
              </Text>
              <Pressable onPress={pick}>
                <Text style={styles.addMore}>+ Add more</Text>
              </Pressable>
            </View>
          }
        />
      )}

      {items.length > 0 && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Text style={styles.hint}>Tip: long-press an item to remove it.</Text>
          <Pressable style={styles.cta} onPress={() => router.push('/arrange')}>
            <Text style={styles.ctaText}>Continue</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  emptyEmoji: { fontSize: 52 },
  emptyTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  pickBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.accent,
    paddingVertical: 14,
    paddingHorizontal: spacing.xl,
    borderRadius: 14,
  },
  pickBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  grid: { padding: spacing.sm },
  column: { gap: spacing.sm, marginBottom: spacing.sm },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
  },
  count: { color: colors.text, fontSize: 15, fontWeight: '700' },
  addMore: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  cell: { flex: 1 / 3, aspectRatio: 1 },
  cellInner: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  videoCell: { alignItems: 'center', justifyContent: 'center' },
  play: { color: '#FFFFFF', fontSize: 26 },
  dur: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  removeDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeDotText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
    gap: spacing.sm,
  },
  hint: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  cta: {
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  ctaText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
});
