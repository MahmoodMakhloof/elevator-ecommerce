/**
 * OWNER: agent "customer-store".
 * Wallet list rows: a ledger entry (credit/debit with reason) and a top-up
 * request (status, resume or cancel while pending).
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Badge, Button, formatDate, Icon, Text, useI18n, useTheme, type storeApi, listSeparator } from '@montra/core';
import { useMoney } from '../lib/format';
import { topupTone } from '../lib/status';
import { RowShell } from './RowShell';

export const TX_ROW_HEIGHT = 72;

interface Place {
  first: boolean;
  last: boolean;
}

function TransactionRowBase({ tx, currency, first, last }: { tx: storeApi.WalletTransaction; currency: string } & Place) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const credit = tx.type === 'CREDIT';
  const reason = t(`store.wallet.reasons.${tx.reason}`);
  const amount = `${credit ? '+' : '−'} ${money(tx.amount, currency)}`;
  return (
    <RowShell first={first} last={last}>
      <View style={styles.row} accessible accessibilityLabel={`${reason}${listSeparator()}${amount}`}>
        <Icon name={credit ? 'arrow-down-circle' : 'arrow-up-circle'} size={24} color={credit ? theme.colors.success : theme.colors.danger} />
        <View style={styles.flex}>
          <Text variant="label" numberOfLines={1}>
            {reason}
          </Text>
          <Text variant="small" numberOfLines={1}>
            {tx.description || formatDate(tx.createdAt, locale, true)}
          </Text>
        </View>
        <Text variant="bodyStrong" tone={credit ? 'success' : 'danger'}>
          {amount}
        </Text>
      </View>
    </RowShell>
  );
}

function TopupRowBase({ topup, currency, onResume, onCancel, first, last }: { topup: storeApi.WalletTopup; currency: string; onResume: () => void; onCancel: () => void } & Place) {
  const { t, locale } = useI18n();
  const money = useMoney();
  const pending = topup.status === 'PENDING';
  return (
    <RowShell first={first} last={last}>
      <View style={styles.topup}>
        <View style={styles.line}>
          <Text variant="bodyStrong" style={styles.flex}>
            {money(topup.amount, currency)}
          </Text>
          <Badge label={t(`store.wallet.topupStatus.${topup.status}`)} tone={topupTone(topup.status)} />
        </View>
        <Text variant="small">{`${topup.referenceCode} · ${t(`store.wallet.methods.${topup.method}`)} · ${formatDate(topup.createdAt, locale)}`}</Text>
        {topup.rejectionReason ? (
          <Text variant="caption" tone="danger">
            {topup.rejectionReason}
          </Text>
        ) : null}
        {pending ? (
          <View style={styles.line}>
            <Button label={t('store.wallet.uploadReceipt')} size="sm" variant="outline" icon="cloud-upload-outline" onPress={onResume} />
            <Button label={t('store.wallet.cancelTopup')} size="sm" variant="ghost" onPress={onCancel} />
          </View>
        ) : null}
      </View>
    </RowShell>
  );
}

export const TransactionRow = memo(TransactionRowBase);
export const TopupRow = memo(TopupRowBase);

const styles = StyleSheet.create({
  row: { height: TX_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  flex: { flex: 1 },
  topup: { padding: 16, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
