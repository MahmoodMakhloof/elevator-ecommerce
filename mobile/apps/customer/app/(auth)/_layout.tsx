/** OWNER: foundation. Presented as a modal over the screen that asked for sign-in. */

import { Stack } from 'expo-router';
import { useTheme } from '@montra/core';
import { useAuthModal } from '../../src/lib/auth';

export default function AuthLayout() {
  const theme = useTheme();
  useAuthModal();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    />
  );
}
