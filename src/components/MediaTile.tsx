import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/lib/colors';
import { formatSeconds, type MediaItem } from '@/lib/timeline';

type Props = {
  item: MediaItem;
  index: number;
  total: number;
  /** Seconds this item is on screen (photo duration, or video native length). */
  durationSeconds: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
};

function MediaTileBase({
  item,
  index,
  total,
  durationSeconds,
  onMoveUp,
  onMoveDown,
  onRemove,
}: Props) {
  const isVideo = item.type === 'video';

  return (
    <View style={styles.row}>
      <Text style={styles.order}>{index + 1}</Text>

      <View style={styles.thumb}>
        {isVideo ? (
          <View style={styles.videoThumb}>
            <Text style={styles.playGlyph}>▶</Text>
          </View>
        ) : (
          <Image source={{ uri: item.uri }} style={styles.image} contentFit="cover" />
        )}
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{isVideo ? 'VIDEO' : 'PHOTO'}</Text>
        </View>
      </View>

      <View style={styles.meta}>
        <Text style={styles.duration}>{formatSeconds(durationSeconds)}</Text>
        <Text style={styles.subtle}>
          {isVideo ? 'kept full length' : 'auto-timed'}
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={onMoveUp}
          disabled={index === 0}
          style={[styles.iconBtn, index === 0 && styles.iconDisabled]}
          hitSlop={6}>
          <Text style={styles.iconText}>↑</Text>
        </Pressable>
        <Pressable
          onPress={onMoveDown}
          disabled={index === total - 1}
          style={[styles.iconBtn, index === total - 1 && styles.iconDisabled]}
          hitSlop={6}>
          <Text style={styles.iconText}>↓</Text>
        </Pressable>
        <Pressable onPress={onRemove} style={styles.iconBtn} hitSlop={6}>
          <Text style={[styles.iconText, styles.removeText]}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}

const THUMB = 56;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  order: {
    width: 18,
    textAlign: 'center',
    color: colors.textMuted,
    fontWeight: '700',
    fontSize: 13,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
  },
  image: { width: '100%', height: '100%' },
  videoThumb: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2B2B36',
  },
  playGlyph: { color: '#FFFFFF', fontSize: 20 },
  badge: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingVertical: 1,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  meta: { flex: 1 },
  duration: { color: colors.text, fontSize: 16, fontWeight: '700' },
  subtle: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  iconDisabled: { opacity: 0.3 },
  iconText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  removeText: { color: colors.danger },
});

export const MediaTile = memo(MediaTileBase);
