/**
 * «عليك مستحقات لمونترا»: open commission invoices of a technician, and a firm
 * line when they already pause new instant jobs. The invoices are paid on the
 * web (Montra invoices); this banner opens that page.
 */

import { Linking, StyleSheet } from 'react-native';
import { Button, Card, Text, config, formatMoney, servicesApi, useI18n } from '@montra/core';

export function DuesBanner({ dues }: { dues: servicesApi.InstantDues | null | undefined }) {
  const { t, locale } = useI18n();
  if (!dues || dues.open <= 0) return null;
  const amount = formatMoney(dues.open, dues.currency, 2, locale);
  return (
    <Card style={styles.gap}>
      <Text variant="label" tone={dues.blocked ? 'danger' : undefined} accessibilityRole={dues.blocked ? 'alert' : undefined}>
        {dues.blocked ? t('services.instant.provider.dues.blocked', { amount }) : t('services.instant.provider.dues.owed', { amount, count: dues.count })}
      </Text>
      <Button label={t('services.instant.provider.dues.pay')} variant="outline" size="sm" onPress={() => void Linking.openURL(`${config.webUrl}${dues.link || '/account/charges'}`)} />
    </Card>
  );
}

const styles = StyleSheet.create({ gap: { gap: 8 } });
