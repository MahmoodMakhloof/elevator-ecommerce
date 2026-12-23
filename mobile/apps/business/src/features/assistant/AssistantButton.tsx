/**
 * «المساعد» in the inbox header (both modes): inbox summaries, offers (sent after «تأكيد»), shop
 * and cabin orders. The inbox's one way in: it replaced the ask field at the top of the list and
 * the floating button, which covered the rows.
 */
import { Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, useI18n, useTheme } from '@montra/core';

export function AssistantButton() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={() => router.push('/assistant')}
      accessibilityRole="button"
      accessibilityLabel={t('shared.assistant.open')}
      hitSlop={2}
      style={({ pressed }) => [styles.button, { backgroundColor: c.ink2, borderRadius: theme.radius.md, opacity: pressed ? 0.8 : 1 }]}
      testID="inbox-assistant"
    >
      <Icon name="chatbubble-ellipses-outline" size={20} color={c.onInk} />
      <Text variant="label" style={[styles.text, { color: c.onInk }]}>
        {t('shared.assistant.short')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 },
  text: { fontWeight: '700' },
});
