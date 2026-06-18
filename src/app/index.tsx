import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/lib/colors';

function Step({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNum}>
        <Text style={styles.stepNumText}>{n}</Text>
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepText}>{body}</Text>
      </View>
    </View>
  );
}

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.emoji}>🎬</Text>
        <Text style={styles.title}>Make a 90-second reel</Text>
        <Text style={styles.subtitle}>
          Pick your photos and videos — we time the photos automatically so everything fits into 90
          seconds.
        </Text>

        <View style={styles.steps}>
          <Step n="1" title="Pick photos & videos" body="Choose anything from your gallery, in any order." />
          <Step
            n="2"
            title="Photos get timed for you"
            body="Videos keep their full length. Photos fill the rest of the 90 seconds — or set them all with one number."
          />
          <Step
            n="3"
            title="Save, then add your song"
            body="Save the reel to your phone, open Instagram, and add your trending song the usual way."
          />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        <Pressable style={styles.cta} onPress={() => router.push('/select')}>
          <Text style={styles.ctaText}>Create a reel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  emoji: { fontSize: 56, textAlign: 'center', marginTop: spacing.lg },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    textAlign: 'center',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
  steps: { gap: spacing.md, marginTop: spacing.lg },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  stepNum: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { color: '#FFFFFF', fontWeight: '900', fontSize: 16 },
  stepBody: { flex: 1 },
  stepTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  stepText: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 2 },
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
  ctaText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
});
