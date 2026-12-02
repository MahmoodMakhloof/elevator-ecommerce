/**
 * OWNER: agent "PROVIDERS". Rating after a contact: stars + optional comment.
 * The server accepts it 24 h after the contact (RATING_TOO_SOON otherwise);
 * before that the box shows when it opens.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Input, Stars, Text, apiErrorMessage, relativeTime, toast, useI18n } from '@montra/core';

interface Props {
  rateableAt: string | null;
  myReview: { rating: number; comment: string | null } | null;
  submit: (input: { rating: number; comment?: string }) => Promise<{ counted: boolean }>;
  onDone: (review: { rating: number; comment: string | null }) => void;
}

export function RateBox({ rateableAt, myReview, submit, onDone }: Props) {
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  if (myReview) {
    return (
      <Card>
        <View style={styles.gap}>
          <Text variant="label">{t('services.rate.yours')}</Text>
          <Stars rating={myReview.rating} size={18} />
          {myReview.comment ? <Text>{myReview.comment}</Text> : null}
        </View>
      </Card>
    );
  }
  if (rateableAt && new Date(rateableAt).getTime() > Date.now()) {
    return (
      <Text variant="caption" tone="muted">
        {t('services.rate.availableAt', { time: relativeTime(rateableAt, t) })}
      </Text>
    );
  }
  const send = async () => {
    if (!rating) {
      toast.error(t('services.rate.pick'));
      return;
    }
    setBusy(true);
    try {
      const res = await submit({ rating, comment: comment.trim() || undefined });
      toast.success(res.counted ? t('services.rate.done') : t('services.rate.notCounted'));
      onDone({ rating, comment: comment.trim() || null });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.job.actionFailed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <View style={styles.gap}>
        <Text variant="label">{t('services.rate.title')}</Text>
        <Stars rating={rating} size={28} onChange={setRating} />
        <Input label={t('services.rate.comment')} value={comment} onChangeText={setComment} multiline maxLength={1000} />
        <Button label={t('services.rate.submit')} onPress={() => void send()} loading={busy} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ gap: { gap: 10 } });
