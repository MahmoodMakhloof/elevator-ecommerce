/** OWNER: foundation. Presented as a modal over the screen that asked for sign-in. */

import { Stack } from 'expo-router';
import { useTheme } from '@montra/core';

export default function AuthLayout() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    />
  );
}
