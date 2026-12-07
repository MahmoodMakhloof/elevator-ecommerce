/**
 * «دليل الصيانة» entry on the technician Home (TechHome): one shadow-1 row
 * (icon on actionSoft, title, one line, chevron) that opens the native hub.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, elevation, listSeparator, useI18n, useTheme } from '@montra/core';

export function GuidesTile() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const title = t('guides.tile.title');
  const hint = t('guides.tile.hint');
  return (
    <Pressable
      onPress={() => router.push('/guides')}
      accessibilityRole="button"
      accessibilityLabel={`${title}${listSeparator()}${hint}`}
      style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
    >
      <View style={[styles.icon, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
        <Icon name="book-outline" size={24} color={c.actionText} />
      </View>
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {hint}
        </Text>
      </View>
      <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 72 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
});
