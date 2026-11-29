import { Linking, Share, View } from 'react-native';
import { Button, Card, Loading, Text, useApi, useI18n, useTheme, type projectsApi } from '@montra/core';
import { InfoRow } from './InfoRow';

/**
 * Montra's bank / InstaPay account for a transfer. The backend serves these
 * details to signed-in customers only (anti-phishing), so each caller passes
 * its own endpoint (cabin, service). Values are selectable, and "share"
 * hands them to any app (notes, WhatsApp) since the app has no clipboard module.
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

  const rows: Array<[string, string]> = (
    [
      [t('projects.payment.bankName'), d.bankName],
      [t('projects.payment.accountName'), d.accountName],
      [t('projects.payment.accountNumber'), d.accountNumber],
      [t('projects.payment.iban'), d.iban],
      [t('projects.payment.instapay'), d.instapay],
    ] as Array<[string, string]>
  ).filter(([, v]) => !!v);

  const share = () => {
    const text = [amountLabel, ...rows.map(([k, v]) => `${k}: ${v}`), d.notes].filter(Boolean).join('\n');
    void Share.share({ message: text });
  };

  return (
    <Card>
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subheading">{t('projects.payment.transferTo')}</Text>
        {amountLabel ? <Text variant="bodyStrong" tone="primary">{amountLabel}</Text> : null}
        {rows.map(([k, v]) => (
          <InfoRow key={k} label={k} value={v} ltr selectable />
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
          <Button label={t('projects.payment.shareDetails')} icon="share-outline" size="sm" variant="outline" onPress={share} />
        </View>
      </View>
    </Card>
  );
}
