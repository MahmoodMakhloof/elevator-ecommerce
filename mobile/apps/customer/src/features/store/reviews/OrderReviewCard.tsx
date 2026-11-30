/**
 * Rate a delivered store order (backend/src/reviews): one review per order,
 * for Montra — the customer never names a supplier. Shows the submitted
 * review once there is one (GET /reviews/order/:id returns the customer's own).
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Input, Stars, Text, errorMessage, storeApi, toast, useApi, useI18n } from '@montra/core';

export function OrderReviewCard({ orderId }: { orderId: string }) {
  const { t } = useI18n();
  const existing = useApi((signal) => storeApi.orderReviews(orderId, signal), [orderId]);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  if (existing.loading || existing.error) return null;
  const mine = existing.data?.[0];
  if (mine) {
    return (
      <Card style={styles.card}>
        <Text variant="label">{t('store.reviews.yours')}</Text>
        <View style={styles.stars}>
          <Stars rating={mine.rating} size={22} />
        </View>
        {mine.comment ? <Text variant="body">{mine.comment}</Text> : null}
      </Card>
    );
  }

  const send = async () => {
    if (!rating) {
      toast.info(t('store.reviews.pickStars'));
      return;
    }
    setBusy(true);
    try {
      const text = comment.trim();
      await storeApi.reviewOrder({ orderId, rating, comment: text || undefined });
      toast.success(t('store.reviews.thanks'));
      existing.setData([{ id: 'local', rating, comment: text || null, createdAt: new Date().toISOString() }]);
    } catch (err) {
      toast.error(`${t('store.reviews.failed')} ${errorMessage(err, t)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text variant="subheading">{t('store.reviews.question')}</Text>
      {/* Stars run left-to-right in every language, like ratings everywhere. */}
      <View style={styles.stars}>
        <Stars rating={rating} size={36} onChange={setRating} />
      </View>
      <Input
        label={t('store.reviews.comment')}
        placeholder={t('store.reviews.commentPlaceholder')}
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={2000}
      />
      <Button label={t('store.reviews.send')} variant="electric" icon="star" loading={busy} disabled={!rating} fullWidth onPress={() => void send()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  stars: { alignItems: 'center', direction: 'ltr' },
});
