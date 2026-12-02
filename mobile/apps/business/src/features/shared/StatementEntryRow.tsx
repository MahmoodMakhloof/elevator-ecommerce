/**
 * OWNER: agent "business-factory-shared".
 * One ledger line in neutral wording. Sign convention from the backend:
 * + raises what the account owes, − lowers it (or raises what it is owed),
 * so a positive amount is shown in the warning tone and a negative in success.
 */

import { StyleSheet, View } from 'react-native';
import { formatDate, Text, useI18n, type cabinApi, listSeparator } from '@montra/core';
import { usePlatformMoney } from './money';

const FACTORY_WORDED = new Set<cabinApi.StatementEntryType>(['HELD_MONEY_CREDITED', 'DUES_TAKEN_FROM_HELD']);

export function balanceLabel(balance: number, money: (n: number) => string, t: (k: string, v?: Record<string, string>) => string): string {
  if (balance > 0.005) return t('shared.statement.balanceYouOwe', { amount: money(balance) });
  if (balance < -0.005) return t('shared.statement.balanceOwedToYou', { amount: money(-balance) });
  return t('shared.statement.balanceSettled');
}

export function StatementEntryRow({ entry, isFactory }: { entry: cabinApi.StatementEntry; isFactory: boolean }) {
  const { t, locale } = useI18n();
  const money = usePlatformMoney();
  const title = t(`shared.statement.entry.${entry.type}`);
  // Factories read "deposit" where suppliers read "customer money" (only these two lines differ).
  const detailKey =
    isFactory && FACTORY_WORDED.has(entry.type) ? `shared.statement.entryDetailFactory.${entry.type}` : `shared.statement.entryDetail.${entry.type}`;
  const detail = entry.reference ? t(detailKey, { ref: entry.reference }) : null;
  const sign = entry.amount > 0 ? '+' : entry.amount < 0 ? '−' : '';
  const amount = `${sign}${money(Math.abs(entry.amount))}`;
  const after = t('shared.statement.balanceAfter', { balance: balanceLabel(entry.balanceAfter, money, t) });

  return (
    <View style={styles.row} accessible accessibilityLabel={[title, amount, detail, formatDate(entry.date, locale), after].filter(Boolean).join(listSeparator())}>
      <View style={styles.body}>
        <Text variant="bodyStrong">{title}</Text>
        {detail ? <Text variant="caption">{detail}</Text> : null}
        <Text variant="small">
          {formatDate(entry.date, locale, true)} • {after}
        </Text>
      </View>
      <Text variant="bodyStrong" tone={entry.amount > 0 ? 'warning' : entry.amount < 0 ? 'success' : 'muted'} style={styles.amount}>
        {amount}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10 },
  body: { flex: 1, gap: 2 },
  amount: { writingDirection: 'ltr' },
});
