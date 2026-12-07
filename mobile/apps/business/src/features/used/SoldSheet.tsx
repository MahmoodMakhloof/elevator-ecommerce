/**
 * «تم البيع» (v10 buyer #6 / seller #10; same file in the customer and business
 * apps): marks a used listing SOLD with optional details — the price it sold
 * for, and the buyer: one of the people who revealed my number on it
 * (GET /used/me/listings/:id/buyers) or «خارج مونترا». The price is the
 * seller's own word and is never shown to other users. Double taps send once.
 */

import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Button,
  Input,
  ListSkeleton,
  Modal,
  Text,
  apiErrorMessage,
  currencyLabel,
  formatDate,
  normalizeDigits,
  toast,
  useApi,
  useI18n,
  useTheme,
  usedApi,
} from '@montra/core';

function Option({ label, hint, selected, onPress }: { label: string; hint?: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      style={[
        styles.option,
        {
          borderRadius: theme.radius.lg,
          borderColor: selected ? c.action : c.border,
          borderWidth: selected ? 2 : 1,
          backgroundColor: selected ? c.actionSoft : c.card,
          paddingHorizontal: selected ? 15 : 16,
        },
      ]}
    >
      <View style={[styles.radio, { borderColor: selected ? c.action : c.iconFaint }]}>
        {selected ? <View style={[styles.dot, { backgroundColor: c.action }]} /> : null}
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function SoldSheet({
  visible,
  onClose,
  listing,
  onSold,
}: {
  visible: boolean;
  onClose: () => void;
  listing: Pick<usedApi.Listing, 'id' | 'currency' | 'currencyDecimals'>;
  onSold: (l: usedApi.Listing) => void;
}) {
  const { t, locale } = useI18n();
  const buyers = useApi((signal) => usedApi.listingBuyers(listing.id, signal), [listing.id, visible], { enabled: visible });
  const [buyer, setBuyer] = useState<string | null>(null); // revealId | 'outside' | null (not said)
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const items = buyers.data?.items ?? [];

  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const n = Number(normalizeDigits(price).replace(/[,\s]/g, ''));
      const sold: usedApi.SoldDetails = {
        ...(Number.isFinite(n) && n > 0 ? { soldPrice: n } : {}),
        ...(buyer === 'outside' ? { soldOutside: true } : buyer ? { buyerRevealId: buyer } : {}),
      };
      const l = await usedApi.setStatus(listing.id, 'SOLD', sold);
      toast.success(t('used.listing.soldDone'));
      onSold(l);
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('used.listing.failed')));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('used.sold.title')}
      footer={<Button label={t('used.sold.confirm')} icon="checkmark-done-outline" size="lg" fullWidth loading={busy} onPress={() => void send()} />}
    >
      <Text variant="caption" tone="muted">
        {t('used.sold.hint')}
      </Text>
      <Input
        label={t('used.sold.price', { currency: currencyLabel(listing.currency, locale) })}
        value={price}
        onChangeText={(v) => setPrice(normalizeDigits(v).replace(/[^\d.,]/g, ''))}
        keyboardType="decimal-pad"
        maxLength={13}
        ltr
      />
      <Text variant="label">{t('used.sold.buyer')}</Text>
      {buyers.loading && !buyers.data ? (
        <ListSkeleton rows={2} />
      ) : (
        <View style={styles.options} accessibilityRole="radiogroup">
          {items.map((b) => (
            <Option
              key={b.revealId}
              label={b.name || t('used.sold.unnamed')}
              hint={t('used.sold.contactedOn', { date: formatDate(b.contactedAt, locale) })}
              selected={buyer === b.revealId}
              onPress={() => setBuyer(buyer === b.revealId ? null : b.revealId)}
            />
          ))}
          <Option label={t('used.sold.outside')} selected={buyer === 'outside'} onPress={() => setBuyer(buyer === 'outside' ? null : 'outside')} />
          {buyers.error ? (
            <Text variant="caption" tone="muted">
              {t('used.sold.buyersFailed')}
            </Text>
          ) : null}
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 8 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1, gap: 2 },
});
