/**
 * The one field of every Home: the search on the start side (parts, and fault codes for a
 * technician: the same screen finds both), «المساعد» on the end side. It replaces three ways
 * in (the ask field, the search link under it and the floating button). Both open their own
 * screen, where the typing happens.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, useI18n, useTheme } from '@montra/core';
import { useNarrow } from './HomeParts';

export function HomeSearch({ placeholder }: { placeholder?: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const narrow = useNarrow();
  const hint = placeholder ?? t('roleHome.customer.search');
  return (
    <View style={[styles.field, { backgroundColor: c.card, borderColor: c.borderStrong, borderRadius: theme.radius.md }]}>
      <Pressable
        onPress={() => router.push('/shop/search')}
        accessibilityRole="search"
        accessibilityLabel={hint}
        style={({ pressed }) => [styles.search, pressed && { backgroundColor: c.background }]}
        testID="home-search"
      >
        <Icon name="search-outline" size={20} color={c.tabInactive} />
        <Text tone="muted" numberOfLines={1} style={[styles.flex, { fontSize: narrow ? 14 : 15 }]}>
          {hint}
        </Text>
      </Pressable>
      <View style={[styles.rule, { backgroundColor: c.border }]} />
      <Pressable
        onPress={() => router.push('/project/assistant')}
        accessibilityRole="button"
        accessibilityLabel={t('nav.inbox.assistant')}
        accessibilityHint={t('nav.inbox.assistantHint')}
        style={({ pressed }) => [styles.ask, pressed && { backgroundColor: c.actionSoft }]}
        testID="home-ask"
      >
        <Icon name="chatbubble-ellipses-outline" size={20} color={c.actionText} />
        <Text variant="label" style={[styles.askText, { color: c.actionText }]}>
          {t('nav.inbox.assistantShort')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1, overflow: 'hidden' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingStart: 14, paddingEnd: 8 },
  rule: { width: 1, height: 24 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 50, paddingHorizontal: 14 },
  askText: { fontWeight: '700' },
});
