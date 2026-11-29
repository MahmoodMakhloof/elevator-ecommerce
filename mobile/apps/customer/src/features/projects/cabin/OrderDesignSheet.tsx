import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Input, Modal, Text, apiErrorMessage, projectsApi, toast, useI18n, useTheme } from '@montra/core';

/**
 * Native "order this design" step (POST /cabin/designs/:id/submit). Used from
 * the designs list and when the studio page asks the app to order through
 * the bridge. The order opens on success; the server's price is authoritative.
 */
export function OrderDesignSheet({ designId, onClose, replace = false }: { designId: string | null; onClose: () => void; replace?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (designId) setNotes('');
  }, [designId]);

  const submit = async () => {
    if (!designId) return;
    setBusy(true);
    try {
      const order = await projectsApi.submitCabinDesign(designId, { notes: notes.trim() || undefined });
      toast.success(t('projects.cabin.orderPlaced'));
      onClose();
      const href = { pathname: '/project/cabin-orders/[id]', params: { id: order.id } } as const;
      if (replace) router.replace(href);
      else router.push(href);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.cabin.orderFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={!!designId}
      onClose={onClose}
      title={t('projects.cabin.orderTitle')}
      footer={<Button label={t('projects.cabin.confirmOrder')} variant="electric" icon="checkmark" onPress={submit} loading={busy} fullWidth />}
    >
      <View style={{ gap: theme.spacing.md }}>
        <Text variant="caption">{t('projects.cabin.orderHint')}</Text>
        <Input label={`${t('projects.cabin.notes')} (${t('common.optional')})`} value={notes} onChangeText={setNotes} multiline maxLength={2000} />
      </View>
    </Modal>
  );
}
