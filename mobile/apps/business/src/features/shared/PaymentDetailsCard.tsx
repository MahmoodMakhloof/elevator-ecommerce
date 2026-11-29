/**
 * OWNER: agent "business-factory-shared".
 * «كيف تسدّد؟» — the platform bank / InstaPay account (GET /platform/payment-details).
 * No clipboard module ships in the app, so the account is shared with the
 * system share sheet (paste into a banking app, send to the accountant…).
 */

import { Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, cabinApi, SectionHeader, Text, useApi, useI18n } from '@montra/core';
import { InfoRow } from './InfoRow';

export function PaymentDetailsCard() {
  const { t } = useI18n();
  const { data, loading, error } = useApi((signal) => cabinApi.getPlatformPaymentDetails(signal), []);
  const account = data && data.isConfigured ? data : null;

  const rows: Array<[string, string]> = account
    ? ([
        [t('shared.finance.accountBank'), account.bankName],
        [t('shared.finance.accountName'), account.accountName],
        [t('shared.finance.accountNumber'), account.accountNumber],
        [t('shared.finance.accountIban'), account.iban],
        [t('shared.finance.accountInstapay'), account.instapay],
        [t('shared.finance.accountNotes'), account.notes],
      ] as Array<[string, string]>).filter(([, v]) => !!v)
    : [];

  const share = () => {
    void Share.share({ message: rows.map(([k, v]) => `${k}: ${v}`).join('\n') }).catch(() => undefined);
  };

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('shared.finance.howToPayTitle')} />
      <Text variant="body">{account ? t('shared.finance.howToPayBody') : t('shared.finance.howToPayNoAccount')}</Text>
      {loading ? null : error ? (
        <Text variant="caption" tone="muted">
          {t('shared.finance.paymentDetailsError')}
        </Text>
      ) : account ? (
        <View>
          {rows.map(([label, value]) => (
            <InfoRow key={label} label={label} value={value} ltr={label !== t('shared.finance.accountName') && label !== t('shared.finance.accountNotes')} />
          ))}
          <Button label={t('shared.finance.shareAccount')} variant="outline" icon="share-outline" onPress={share} fullWidth />
        </View>
      ) : null}
      <Button
        label={t('shared.finance.contactSupport')}
        variant="ghost"
        icon="chatbubbles-outline"
        onPress={() => router.push('/account/support/new')}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
});
