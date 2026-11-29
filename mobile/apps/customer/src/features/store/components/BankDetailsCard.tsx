/**
 * OWNER: agent "customer-store".
 * Platform bank / InstaPay details to transfer to. Account number, IBAN,
 * InstaPay handle and the transfer reference get copy buttons (expo-clipboard
 * + toast); the InstaPay link, when the admin set a valid one, opens the bank app directly.
 */

import { Linking, StyleSheet, View } from 'react-native';
import { Button, Card, CopyButton, Text, useI18n, type storeApi } from '@montra/core';

export function BankDetailsCard({ account, amountLabel, reference }: { account: storeApi.CompanyAccount; amountLabel?: string; reference?: string }) {
  const { t } = useI18n();
  const rows: Array<[string, string | undefined, boolean]> = [
    [t('store.bank.bankName'), account.bankName, false],
    [t('store.bank.accountName'), account.accountName, false],
    [t('store.bank.accountNumber'), account.accountNumber, true],
    [t('store.bank.iban'), account.iban, true],
    [t('store.bank.instapay'), account.instapay, true],
  ];
  return (
    <Card style={styles.card}>
      <Text variant="subheading">{t('store.bank.title')}</Text>
      {amountLabel ? (
        <View style={styles.row}>
          <Text variant="label" style={styles.label}>
            {t('store.bank.amount')}
          </Text>
          <Text variant="heading" selectable>
            {amountLabel}
          </Text>
        </View>
      ) : null}
      {reference ? (
        <View style={styles.row}>
          <Text variant="label" style={styles.label}>
            {t('store.bank.reference')}
          </Text>
          <Text variant="bodyStrong" selectable style={[styles.value, styles.ltr]}>
            {reference}
          </Text>
          <CopyButton value={reference} label={t('store.bank.reference')} />
        </View>
      ) : null}
      {rows
        .filter(([, v]) => !!v)
        .map(([label, value, ltr]) => (
          <View key={label} style={styles.row}>
            <Text variant="label" style={styles.label}>
              {label}
            </Text>
            <Text variant="body" selectable style={[styles.value, ltr && styles.ltr]}>
              {value}
            </Text>
            {ltr && value ? <CopyButton value={value} label={label} /> : null}
          </View>
        ))}
      {account.notes ? <Text variant="caption">{account.notes}</Text> : null}
      {account.instapayLink ? (
        <Button label={t('store.bank.payInstapay')} variant="electric" icon="flash-outline" onPress={() => void Linking.openURL(account.instapayLink ?? '')} fullWidth />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  label: { minWidth: 110 },
  value: { flex: 1 },
  ltr: { writingDirection: 'ltr' },
});
