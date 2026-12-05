/**
 * OWNER: agent "business-factory-shared".
 * A dues invoice in a list; opens the invoice detail screen.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, cabinApi, formatDate, Icon, Price, Text, useI18n, useTheme, type BadgeTone, listSeparator } from '@montra/core';
import { usePlatformMoney } from './money';

export const INVOICE_TONES: Record<cabinApi.DuesInvoiceStatus, BadgeTone> = {
  DRAFT: 'neutral',
  ISSUED: 'warning',
  PAID: 'success',
  OVERDUE: 'danger',
  CANCELLED: 'neutral',
};

/** ISSUED past its due date reads as overdue before the nightly job flips it. */
export function isOverdue(status: cabinApi.DuesInvoiceStatus, dueDate: string | null): boolean {
  return status === 'OVERDUE' || (status === 'ISSUED' && !!dueDate && new Date(dueDate).getTime() < Date.now());
}

export interface InvoiceRowProps {
  id: string;
  number: string;
  amount: number;
  status: cabinApi.DuesInvoiceStatus;
  dueDate: string | null;
}

export function InvoiceRow({ id, number, amount, status, dueDate }: InvoiceRowProps) {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const money = usePlatformMoney();
  const overdue = isOverdue(status, dueDate);
  const title = t('shared.invoices.number', { number });
  const statusLabel = t(`shared.invoices.status.${status}`);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${listSeparator()}${money(amount)}${listSeparator()}${statusLabel}`}
      onPress={() => router.push({ pathname: '/account/invoices/[id]', params: { id } })}
      style={({ pressed }: { pressed: boolean }) => [styles.row, pressed ? { opacity: 0.7 } : null]}
    >
      <View style={styles.body}>
        <Text variant="bodyStrong">{title}</Text>
        {dueDate ? (
          <Text variant="caption" tone={overdue ? 'danger' : 'muted'}>
            {overdue ? t('shared.invoices.overdue') : t('shared.invoices.dueDate', { date: formatDate(dueDate, locale) })}
          </Text>
        ) : null}
      </View>
      <View style={styles.end}>
        <Price amount={amount} currency={cabinApi.PLATFORM_CURRENCY} variant="bodyStrong" style={{ fontWeight: '700' }} currencyStyle={{ fontSize: 12 }} />
        <Badge label={statusLabel} tone={INVOICE_TONES[status] ?? 'neutral'} />
      </View>
      <Icon name="chevron-forward" size={20} color={colors.iconFaint} flipRTL />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  body: { flex: 1, gap: 2 },
  end: { alignItems: 'flex-end', gap: 4 },
});
