import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Input, Modal, Text, useI18n, useTheme } from '@montra/core';

/**
 * Bottom sheet that asks for a reason before a negative action (reject a
 * quotation, decline a quote). `minLength` mirrors the backend DTO so the
 * server never has to answer 400 for a too-short reason.
 */
export function ReasonSheet({
  visible,
  onClose,
  title,
  message,
  confirmLabel,
  minLength = 0,
  required = false,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  message?: string;
  confirmLabel: string;
  minLength?: number;
  required?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setReason('');
  }, [visible]);
  const trimmed = reason.trim();
  const tooShort = (required || trimmed.length > 0) && trimmed.length < Math.max(minLength, required ? 1 : 0);

  const submit = async () => {
    if (tooShort) return;
    setBusy(true);
    try {
      await onConfirm(trimmed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={title}
      footer={<Button label={confirmLabel} variant="destructive" onPress={submit} loading={busy} disabled={tooShort} fullWidth />}
    >
      <View style={{ gap: theme.spacing.md }}>
        {message ? <Text variant="caption">{message}</Text> : null}
        <Input
          label={required ? t('projects.common.reason') : `${t('projects.common.reason')} (${t('common.optional')})`}
          value={reason}
          onChangeText={setReason}
          multiline
          maxLength={1000}
          error={tooShort && trimmed.length > 0 ? t('projects.common.reasonTooShort', { min: minLength }) : null}
        />
      </View>
    </Modal>
  );
}
