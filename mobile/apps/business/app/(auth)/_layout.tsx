/** OWNER: foundation. Signed-in users never stay here. */

import { Redirect, Stack } from 'expo-router';
import { useSession, useTheme } from '@montra/core';

export default function AuthLayout() {
  const theme = useTheme();
  const status = useSession((s) => s.status);
  if (status === 'signedIn') return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }} />;
}
