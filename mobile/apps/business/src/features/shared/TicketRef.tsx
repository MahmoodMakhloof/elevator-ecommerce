/**
 * Support tickets about one record (v10 seller #13): a bidder's tender is the
 * one ref a business account owns (backend support/ticket-ref.ts: tender
 * participants), so the tender page opens /account/support/new with it and the
 * ticket is sent with `ref {type,id}`. The chip on the form can be removed.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Card, Icon, ListItem, Text, useI18n, useTheme, type TicketRefType } from '@montra/core';

export function isTicketRefType(v: unknown): v is TicketRefType {
  return v === 'ORDER' || v === 'PART_REQUEST' || v === 'JOB' || v === 'TENDER' || v === 'CABIN_ORDER';
}

export function SupportAboutRow({ type, id, label }: { type: TicketRefType; id: string; label: string }) {
  const { t } = useI18n();
  return (
    <Card padded={false}>
      <ListItem
        leading="help-circle-outline"
        title={t('seller.support.rowTitle')}
        subtitle={t('seller.support.rowSub')}
        onPress={() => router.push({ pathname: '/account/support/new', params: { refType: type, refId: id, refLabel: label } })}
      />
    </Card>
  );
}

export function TicketRefChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[styles.box, { backgroundColor: c.actionSoft, borderRadius: theme.radius.lg }]}>
      <Icon name="link-outline" size={20} color={c.actionText} />
      <View style={styles.flex}>
        <Text variant="caption" tone="muted">
          {t('seller.support.about')}
        </Text>
        <Text variant="bodyStrong" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={t('seller.support.removeRef')} hitSlop={4} style={styles.remove}>
        <Icon name="close" size={20} color={c.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingStart: 16, paddingEnd: 4, paddingVertical: 8 },
  flex: { flex: 1, gap: 2 },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
