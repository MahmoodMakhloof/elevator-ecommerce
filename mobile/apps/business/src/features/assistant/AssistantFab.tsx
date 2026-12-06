/**
 * Floating «مساعد مونترا» button on the business inbox (both modes). Opens the
 * assistant screen. Render it as the last child of a flex:1 View.
 */
import { Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Icon, useI18n, useTheme } from '@montra/core';

export function AssistantFab() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={() => router.push('/assistant')}
      accessibilityRole="button"
      accessibilityLabel={t('shared.assistant.open')}
      hitSlop={8}
      style={({ pressed }) => [styles.fab, { backgroundColor: c.electric, opacity: pressed ? 0.9 : 1, shadowColor: c.text }]}
    >
      <Icon name="sparkles" size={26} color={c.onElectric} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    bottom: 20,
    end: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
