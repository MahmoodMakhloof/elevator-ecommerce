/**
 * OWNER: agent "ADMIN-OPS" — «إبلاغ» on an offer (customer app).
 * Posts POST /market/reports (targetType OFFER, or TRADER for the trader behind it;
 * anchored on the offer). Strings: market.report.* (entries owned by ADMIN-OPS).
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Chip, Input, Modal, Text, apiErrorMessage, http, toast, useI18n } from '@montra/core';

const REASONS = ['MISLEADING', 'NO_RESPONSE', 'FRAUD', 'ABUSIVE', 'SPAM', 'OTHER'] as const;
type Reason = (typeof REASONS)[number];

export function ReportButton({ offerId, traderName }: { offerId: string; traderName?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason | null>(null);
  const [aboutTrader, setAboutTrader] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await http.post('/market/reports', { targetType: aboutTrader ? 'TRADER' : 'OFFER', offerId, reason, note: note.trim() || undefined });
      toast.success(t('market.report.sent'));
      setOpen(false);
      setReason(null);
      setNote('');
    } catch (err) {
      toast.error(apiErrorMessage(err, t('market.report.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button label={t('market.report.button')} variant="ghost" icon="flag-outline" onPress={() => setOpen(true)} />
      <Modal
        visible={open}
        onClose={() => setOpen(false)}
        title={t('market.report.title')}
        footer={<Button label={t('market.report.send')} fullWidth loading={busy} disabled={!reason} onPress={() => void send()} />}
      >
        <Text variant="caption">{t('market.report.hint')}</Text>
        <View style={styles.chips}>
          {REASONS.map((value) => (
            <Chip key={value} label={t(`market.report.reasons.${value}`)} selected={reason === value} onPress={() => setReason(value)} />
          ))}
        </View>
        {traderName ? (
          <Chip
            icon="person-outline"
            label={t('market.report.aboutTrader', { name: traderName })}
            selected={aboutTrader}
            onPress={() => setAboutTrader((v) => !v)}
          />
        ) : null}
        <Input label={t('market.report.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
});
