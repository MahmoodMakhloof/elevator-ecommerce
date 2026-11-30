/** OWNER: agent "PROVIDERS". Report an offer or a provider (POST /service-reports). */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Chip, Input, Modal, apiErrorMessage, servicesApi, toast, useI18n } from '@montra/core';

const REASONS: servicesApi.ServiceReportReason[] = ['NO_RESPONSE', 'MISLEADING', 'FRAUD', 'ABUSIVE', 'SPAM', 'PROHIBITED', 'OTHER'];

interface Props {
  visible: boolean;
  onClose: () => void;
  target: { targetType: 'OFFER'; offerId: string } | { targetType: 'PROVIDER'; providerId: string } | null;
}

export function ReportSheet({ visible, onClose, target }: Props) {
  const { t } = useI18n();
  const [reason, setReason] = useState<servicesApi.ServiceReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!target || !reason) return;
    setBusy(true);
    try {
      await servicesApi.report({ ...target, reason, note: note.trim() || undefined });
      toast.success(t('services.report.sent'));
      setReason(null);
      setNote('');
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.job.actionFailed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      visible={visible && !!target}
      onClose={onClose}
      title={t('services.report.title')}
      footer={<Button label={t('services.report.send')} onPress={() => void send()} loading={busy} disabled={!reason} fullWidth />}
    >
      <View style={styles.chips}>
        {REASONS.map((r) => (
          <Chip key={r} label={t(`services.report.reasons.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
        ))}
      </View>
      <Input label={t('services.report.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />
    </Modal>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 } });
