/**
 * Shown instead of an error when a request comes from outside the pilot area
 * (PILOT_OUT_OF_AREA): a polite «we are not there yet» and a phone field for the
 * waitlist. Mirrors frontend-client/components/pilot/WaitlistCard.tsx; the admin
 * sees the leads under «المرحلة التجريبية» (docs/PILOT.md).
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Input, Text, normalizeDigits, pilotApi, useI18n } from '@montra/core';

export function WaitlistCard({
  countryCode,
  regionId,
  city,
  section,
  phone: initialPhone,
  message,
}: {
  countryCode: string;
  regionId?: string | null;
  city?: string | null;
  section: pilotApi.PilotSection;
  phone?: string | null;
  /** The server's message, when it sent one. */
  message?: string;
}) {
  const { t } = useI18n();
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const digits = normalizeDigits(phone).trim();

  const send = async () => {
    if (state === 'sending' || digits.length < 6) return;
    setState('sending');
    try {
      await pilotApi.joinWaitlist({
        countryCode,
        ...(regionId ? { regionId } : {}),
        ...(city ? { city } : {}),
        phone: digits,
        section,
      });
      setState('done');
    } catch {
      setState('error');
    }
  };

  return (
    <Card style={styles.card} accessibilityLabel={t('market.waitlist.title')}>
      <Text variant="label" accessibilityRole="alert">{t('market.waitlist.title')}</Text>
      <Text variant="small" tone="muted">{message || t('market.waitlist.body')}</Text>
      {state === 'done' ? (
        <Text variant="label" tone="success">{t('market.waitlist.done')}</Text>
      ) : (
        <View style={styles.form}>
          <Input
            label={t('market.waitlist.phone')}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            ltr
            maxLength={20}
          />
          <Button label={t('market.waitlist.cta')} onPress={() => void send()} loading={state === 'sending'} disabled={digits.length < 6} />
        </View>
      )}
      {state === 'error' ? <Text variant="caption" tone="danger" accessibilityRole="alert">{t('market.waitlist.error')}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  form: { gap: 8 },
});
