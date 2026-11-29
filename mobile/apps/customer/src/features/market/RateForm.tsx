/** 1–5 stars + optional comment for the trader of a contacted offer (mirrors web RateTrader). */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Input, Stars, Text, errorMessage, marketApi, toast, useI18n } from '@montra/core';

interface Props {
  offerId: string;
  traderName?: string | null;
  onDone: (review: { rating: number; comment: string | null }) => void;
}

export function RateForm({ offerId, traderName, onDone }: Props) {
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!rating) {
      toast.info(t('market.rate.pickStars'));
      return;
    }
    setBusy(true);
    try {
      const text = comment.trim();
      await marketApi.rateOffer(offerId, { rating, comment: text || undefined });
      toast.success(t('market.rate.thanks'));
      onDone({ rating, comment: text || null });
    } catch (err) {
      toast.error(`${t('market.rate.failed')} ${errorMessage(err, t)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.gap}>
      <Text variant="subheading">{t('market.rate.question', { name: traderName || t('market.rate.traderFallback') })}</Text>
      {/* Stars run left-to-right in every language, like ratings everywhere. */}
      <View style={styles.stars}>
        <Stars rating={rating} size={36} onChange={setRating} />
      </View>
      <Input
        label={t('market.rate.comment')}
        placeholder={t('market.rate.commentPlaceholder')}
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={1000}
      />
      <Button label={t('market.rate.send')} variant="electric" icon="star" loading={busy} disabled={!rating} fullWidth onPress={() => void send()} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  stars: { alignItems: 'center', direction: 'ltr' },
});
