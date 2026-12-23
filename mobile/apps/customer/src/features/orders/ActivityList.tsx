/**
 * The two shapes of a «طلباتي» entry (words from ./describe.ts):
 *   ReplyCard     something waits for the customer: photo, full name, the offers or the amount
 *                 due, and the button that answers it. Only the first card's button is filled.
 *   ActivityRows  everything else: one white card of rows, name first, status under it.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Icon, Text, elevation, joinList, useI18n, useTheme } from '@montra/core';
import { InlineMoney } from '../../components/InlineMoney';
import { Thumb } from '../../components/Thumb';
import type { ActivityView } from './describe';

export function ReplyCard({ view, primary }: { view: ActivityView; primary: boolean }) {
  const theme = useTheme();
  const { locale } = useI18n();
  const open = () => router.push(view.href);
  const ask = view.ask;
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={joinList([view.title, view.meta, ask?.title], locale)}
        style={({ pressed }) => [styles.top, pressed && styles.pressed]}
      >
        <Thumb uri={view.photo} size={56} icon={view.icon} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={2} style={styles.name}>
            {view.title}
          </Text>
          <Text variant="small" numberOfLines={1} style={styles.meta}>
            {view.meta}
          </Text>
        </View>
      </Pressable>
      {ask ? (
        <View style={styles.foot}>
          <View style={styles.flex}>
            <Text variant="label" style={styles.askTitle}>
              {ask.title}
            </Text>
            {ask.price ? (
              <Text variant="small" style={styles.meta}>
                {ask.price.label ? `${ask.price.label} ` : ''}
                <InlineMoney amount={ask.price.amount} currency={ask.price.currency} decimals={ask.price.decimals} size={14} />
                {ask.price.after ? ` ${ask.price.after}` : ''}
              </Text>
            ) : null}
          </View>
          <Button label={ask.action} variant={primary ? 'primary' : 'outline'} onPress={open} style={styles.button} />
        </View>
      ) : null}
    </View>
  );
}

export function ActivityRows({ views }: { views: ReadonlyArray<{ key: string; view: ActivityView }> }) {
  const theme = useTheme();
  const { locale } = useI18n();
  const c = theme.colors;
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      {views.map(({ key, view }, i) => (
        <Pressable
          key={key}
          onPress={() => router.push(view.href)}
          accessibilityRole="button"
          accessibilityLabel={joinList([view.title, view.status], locale)}
          style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && styles.pressed]}
        >
          <Thumb uri={view.photo} size={44} icon={view.icon} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" numberOfLines={2} style={styles.rowName}>
              {view.title}
            </Text>
            <Text variant="small" numberOfLines={2} style={styles.meta}>
              {view.status}
            </Text>
          </View>
          <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { padding: 16, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 13 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  askTitle: { fontWeight: '700' },
  button: { minWidth: 124 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 68 },
  rowName: { fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
