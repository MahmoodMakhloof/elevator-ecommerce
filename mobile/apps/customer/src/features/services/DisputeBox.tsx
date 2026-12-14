/**
 * «عندي اعتراض»: a reason (5+ characters) an admin reads before deciding.
 * Shared by the customer stepper and the technician job screen.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Input, Text, apiErrorMessage, toast, useI18n } from '@montra/core';

export function DisputeBox({ onSubmit, hint }: { onSubmit: (reason: string) => Promise<unknown>; hint?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await onSubmit(reason.trim());
      toast.success(t('services.instant.dispute.sent'));
      setOpen(false);
      setReason('');
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.instant.dispute.failed')));
    } finally {
      setBusy(false);
    }
  };
  if (!open) return <Button label={t('services.instant.dispute.open')} variant="outline" icon="flag-outline" fullWidth onPress={() => setOpen(true)} />;
  return (
    <Card style={styles.gap}>
      <Text variant="label" accessibilityRole="header">{t('services.instant.dispute.title')}</Text>
      {hint ? <Text tone="muted">{hint}</Text> : null}
      <Input label={t('services.instant.dispute.reason')} value={reason} onChangeText={setReason} multiline maxLength={1000} />
      <Button label={t('services.instant.dispute.send')} variant="electric" fullWidth loading={busy} disabled={busy || reason.trim().length < 5} onPress={() => void send()} />
      <Button label={t('services.instant.dispute.back')} variant="outline" fullWidth disabled={busy} onPress={() => setOpen(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({ gap: { gap: 12 } });
