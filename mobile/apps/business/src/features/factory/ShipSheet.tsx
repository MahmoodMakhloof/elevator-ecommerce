/**
 * «تم الشحن» for a cabin order (v10 seller #8): an optional note for the
 * customer (carrier, driver phone…) and an optional expected arrival (chips:
 * tomorrow / in 3 days / in a week / no date) → PATCH …/status SHIPPED with
 * shippingNote / shippingEta. The customer sees both on the order page.
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Chip, Input, Modal, Text, formatDate, useI18n } from '@montra/core';

const NOTE_MAX = 1000;
const ETA_DAYS = [1, 3, 7] as const;

/** Local calendar day as YYYY-MM-DD, `days` from today. */
function dayFromNow(days: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function ShipSheet({
  visible,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: (shipping: { shippingNote?: string; shippingEta?: string }) => void;
}) {
  const { t, locale } = useI18n();
  const [note, setNote] = useState('');
  const [eta, setEta] = useState<number | null>(null);

  useEffect(() => {
    if (visible) {
      setNote('');
      setEta(null);
    }
  }, [visible]);

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('factory.detail.markShipped')}
      footer={
        <Button
          label={t('seller.ship.confirm')}
          icon="car-outline"
          variant="electric"
          size="lg"
          fullWidth
          loading={busy}
          onPress={() =>
            onConfirm({
              ...(note.trim() ? { shippingNote: note.trim().slice(0, NOTE_MAX) } : {}),
              ...(eta !== null ? { shippingEta: dayFromNow(eta) } : {}),
            })
          }
        />
      }
    >
      <Text variant="body">{t('factory.detail.markShippedBody')}</Text>
      <Text variant="label">{t('seller.ship.eta')}</Text>
      <View style={styles.chips}>
        {ETA_DAYS.map((d) => (
          <Chip
            key={d}
            label={`${t(`seller.ship.etaOptions.d${d}`)} · ${formatDate(dayFromNow(d), locale)}`}
            selected={eta === d}
            onPress={() => setEta(eta === d ? null : d)}
          />
        ))}
      </View>
      <Input
        label={t('seller.ship.note')}
        placeholder={t('seller.ship.notePlaceholder')}
        value={note}
        onChangeText={setNote}
        maxLength={NOTE_MAX}
        multiline
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
