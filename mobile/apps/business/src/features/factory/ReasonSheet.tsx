/**
 * OWNER: agent "business-factory-shared".
 * Bottom sheet that asks for a short reason before an irreversible action
 * (declining an offer, cancelling an order). The backend requires the text.
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Input, Modal, Text, useI18n } from '@montra/core';

export interface ReasonSheetProps {
  visible: boolean;
  title: string;
  message: string;
  label: string;
  placeholder: string;
  requiredError: string;
  confirmLabel: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export function ReasonSheet(props: ReasonSheetProps) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (props.visible) {
      setReason('');
      setError(null);
    }
  }, [props.visible]);

  const confirm = () => {
    const text = reason.trim();
    if (!text) {
      setError(props.requiredError);
      return;
    }
    props.onConfirm(text);
  };

  return (
    <Modal
      visible={props.visible}
      onClose={props.onClose}
      title={props.title}
      footer={
        <View style={styles.footer}>
          <Button label={t('common.cancel')} variant="ghost" onPress={props.onClose} style={styles.flex} />
          <Button label={props.confirmLabel} variant="destructive" loading={props.busy} onPress={confirm} style={styles.flex} />
        </View>
      }
    >
      <View style={styles.body}>
        <Text variant="body">{props.message}</Text>
        <Input label={props.label} placeholder={props.placeholder} value={reason} onChangeText={setReason} multiline maxLength={500} error={error} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  footer: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
