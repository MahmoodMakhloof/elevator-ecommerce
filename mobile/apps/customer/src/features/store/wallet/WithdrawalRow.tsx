/** One «سحب الرصيد» request: amount, status, method, account, and the transfer reference / rejection reason. */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Badge, Text, formatDate, useI18n, useTheme, type BadgeTone, type storeApi } from '@montra/core';
import { useMoney } from '../lib/format';

const TONE: Record<storeApi.WithdrawalStatus, BadgeTone> = { PENDING: 'warning', PAID: 'success', REJECTED: 'danger' };

function WithdrawalRowBase({ w }: { w: storeApi.WalletWithdrawal }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  return (
    <View style={[styles.row, { borderBottomColor: theme.colors.border }]}>
      <View style={styles.line}>
        <Text variant="bodyStrong" style={styles.flex}>
          {money(w.amount, w.currency)}
        </Text>
        <Badge label={t(`buyer.withdraw.status.${w.status}`)} tone={TONE[w.status] ?? 'neutral'} />
      </View>
      <Text variant="small">{`${t(`buyer.withdraw.methods.${w.method}`)} · ${formatDate(w.createdAt, locale)}`}</Text>
      <Text variant="caption" tone="muted" numberOfLines={2}>
        {w.accountDetails}
      </Text>
      {w.status === 'PAID' && w.reference ? (
        <Text variant="caption" tone="success" selectable>
          {t('buyer.withdraw.paidRef', { reference: w.reference })}
        </Text>
      ) : null}
      {w.status === 'REJECTED' && w.rejectReason ? (
        <Text variant="caption" tone="danger">
          {t('buyer.withdraw.rejectedReason', { reason: w.rejectReason })}
        </Text>
      ) : null}
    </View>
  );
}

export const WithdrawalRow = memo(WithdrawalRowBase);

const styles = StyleSheet.create({
  row: { padding: 16, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
