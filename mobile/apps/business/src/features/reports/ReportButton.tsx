/**
 * OWNER: agent "ADMIN-OPS" — «إبلاغ» on a request (business app, trader mode).
 * Posts POST /market/reports (targetType REQUEST, or CUSTOMER for its customer;
 * anchored on the request). Strings: trader.report.* (entries owned by ADMIN-OPS).
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Chip, Input, Modal, Text, apiErrorMessage, http, toast, useI18n } from '@montra/core';

const REASONS = ['SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'PROHIBITED', 'OTHER'] as const;
type Reason = (typeof REASONS)[number];

export function ReportButton({ requestId }: { requestId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason | null>(null);
  const [aboutCustomer, setAboutCustomer] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await http.post('/market/reports', { targetType: aboutCustomer ? 'CUSTOMER' : 'REQUEST', requestId, reason, note: note.trim() || undefined });
      toast.success(t('trader.report.sent'));
      setOpen(false);
      setReason(null);
      setNote('');
    } catch (err) {
      toast.error(apiErrorMessage(err, t('trader.report.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button label={t('trader.report.button')} variant="ghost" icon="flag-outline" onPress={() => setOpen(true)} />
      <Modal
        visible={open}
        onClose={() => setOpen(false)}
        title={t('trader.report.title')}
        footer={<Button label={t('trader.report.send')} fullWidth loading={busy} disabled={!reason} onPress={() => void send()} />}
      >
        <Text variant="caption">{t('trader.report.hint')}</Text>
        <View style={styles.chips}>
          {REASONS.map((value) => (
            <Chip key={value} label={t(`trader.report.reasons.${value}`)} selected={reason === value} onPress={() => setReason(value)} />
          ))}
        </View>
        <Chip icon="person-outline" label={t('trader.report.aboutCustomer')} selected={aboutCustomer} onPress={() => setAboutCustomer((v) => !v)} />
        <Input label={t('trader.report.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
});
