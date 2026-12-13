/**
 * Offers on a managed request: «تاجر #N» (+ «موثّق»), the price and terms, and one action: «محادثة».
 * No trader name, phone or contact sheet: payment and delivery are agreed in the chat.
 */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Card, Price, Text, chatOpenThread, errorMessage, toast, useI18n, type ManagedOffer } from '@montra/core';

export function ManagedOffers({ offers, currency, decimals, requestOpen }: { offers: ManagedOffer[]; currency: string; decimals: number; requestOpen: boolean }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const sorted = [...offers].sort((a, b) => Number(a.minPrice) - Number(b.minPrice));

  const open = async (o: ManagedOffer) => {
    if (o.thread) return router.push({ pathname: '/chat/[id]', params: { id: o.thread.id } });
    setBusy(o.id);
    try {
      const th = await chatOpenThread(o.id);
      router.push({ pathname: '/chat/[id]', params: { id: th.id } });
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      {sorted.map((o) => (
        <Card key={o.id}>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text variant="bodyStrong">{o.anonymousLabel}</Text>
                {o.verified ? <Badge label={t('common.chat.verified')} tone="success" /> : null}
              </View>
              <Price amount={Number(o.minPrice)} currency={o.currency ?? currency} decimals={decimals} />
            </View>
            {o.deliveryDays != null ? <Text variant="small" tone="muted">{t('common.chat.delivery', { n: String(o.deliveryDays) })}</Text> : null}
            {o.warrantyMonths != null ? <Text variant="small" tone="muted">{t('common.chat.warranty', { n: String(o.warrantyMonths) })}</Text> : null}
            {o.origin ? <Text variant="small" tone="muted">{t('common.chat.origin', { v: o.origin })}</Text> : null}
            {o.note ? <Text tone="muted">{o.note}</Text> : null}
            <Button
              label={o.thread && o.thread.unread > 0 ? t('common.chat.chatUnread', { n: String(o.thread.unread) }) : t('common.chat.chat')}
              icon="chatbubble-ellipses-outline"
              fullWidth
              loading={busy === o.id}
              disabled={!o.thread && !(requestOpen && o.chatOpen)}
              onPress={() => void open(o)}
            />
          </View>
        </Card>
      ))}
    </View>
  );
}
