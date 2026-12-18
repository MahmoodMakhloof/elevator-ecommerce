/**
 * Floating assistant button (docs/UX_IA.md §1 «زر المساعد»): shown on Home and the Store
 * only (never on forms or checkout). Opens the assistant, which also lives in the «الرسائل» tab.
 * A short visible label says what it is (the bare sparkle read as a favourite/rating star).
 * Screens keep `FAB_CLEARANCE` free at the bottom of their scroll content so it never hides
 * the last row. Render it as a sibling AFTER the screen's <Screen> inside a flex:1 View.
 */

import { Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, useI18n, useTheme } from '@montra/core';

/** Bottom space (button height + margin) the scrolling content under the FAB should leave. */
export const FAB_CLEARANCE = 88;

export function AssistantFab() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={() => router.push('/project/assistant')}
      accessibilityRole="button"
      accessibilityLabel={t('nav.inbox.assistant')}
      accessibilityHint={t('nav.inbox.assistantHint')}
      hitSlop={8}
      style={({ pressed }) => [styles.fab, { backgroundColor: c.electric, opacity: pressed ? 0.9 : 1, shadowColor: c.text }]}
    >
      <Icon name="chatbubble-ellipses-outline" size={22} color={c.onElectric} />
      <Text variant="label" style={{ color: c.onElectric }}>
        {t('nav.inbox.assistantShort')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    bottom: 20,
    end: 16,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    elevation: 4,
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
