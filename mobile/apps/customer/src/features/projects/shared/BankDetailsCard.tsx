import { Linking, View } from 'react-native';
import { Button, Card, CopyButton, Loading, Text, useApi, useI18n, useTheme, type projectsApi } from '@montra/core';
import { InfoRow } from './InfoRow';

/**
 * Montra's bank / InstaPay account for a transfer. The backend serves these
 * details to signed-in customers only (anti-phishing), so each caller passes
 * its own endpoint (cabin, service). Account number, IBAN and InstaPay handle
 * get copy buttons (expo-clipboard + toast) for pasting into the bank app.
 */
export function BankDetailsCard({
  load,
  amountLabel,
}: {
  load: (signal: AbortSignal) => Promise<projectsApi.PlatformBankDetails | null>;
  amountLabel?: string;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const { data, loading, error } = useApi(load, []);

  if (loading) return <Loading inline />;
  const d = data;
  const configured = !!d && (d.isConfigured ?? !!(d.accountNumber || d.iban || d.instapay));
  if (error || !configured || !d) {
    return (
      <Card>
        <Text variant="caption">{t('projects.payment.detailsMissing')}</Text>
      </Card>
    );
  }

  // [label, value, copyable]
  const rows: Array<[string, string, boolean]> = (
    [
      [t('projects.payment.bankName'), d.bankName, false],
      [t('projects.payment.accountName'), d.accountName, false],
      [t('projects.payment.accountNumber'), d.accountNumber, true],
      [t('projects.payment.iban'), d.iban, true],
      [t('projects.payment.instapay'), d.instapay, true],
    ] as Array<[string, string, boolean]>
  ).filter(([, v]) => !!v);

  return (
    <Card>
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subheading">{t('projects.payment.transferTo')}</Text>
        {amountLabel ? <Text variant="bodyStrong" tone="primary">{amountLabel}</Text> : null}
        {rows.map(([k, v, copyable]) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
            <View style={{ flex: 1 }}>
              <InfoRow label={k} value={v} ltr selectable />
            </View>
            {copyable ? <CopyButton value={v} label={k} /> : null}
          </View>
        ))}
        {d.notes ? <Text variant="caption">{d.notes}</Text> : null}
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
          {d.instapayLink ? (
            <Button
              label={t('projects.payment.payInstapay')}
              icon="flash-outline"
              size="sm"
              onPress={() => void Linking.openURL(d.instapayLink!)}
            />
          ) : null}
        </View>
      </View>
    </Card>
  );
}
