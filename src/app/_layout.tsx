import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '@/lib/colors';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="index" options={{ title: 'ReelCreator' }} />
        <Stack.Screen name="select" options={{ title: 'Select media' }} />
        <Stack.Screen name="arrange" options={{ title: 'Arrange & timing' }} />
        <Stack.Screen name="render" options={{ title: 'Create reel' }} />
      </Stack>
    </>
  );
}
