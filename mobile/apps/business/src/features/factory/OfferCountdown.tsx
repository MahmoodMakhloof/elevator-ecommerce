/**
 * OWNER: agent "business-factory-shared".
 * "متبقٍ 3 س و20 د" — time left to answer an offer. Ticks every 30 s (minutes
 * precision is enough and keeps re-renders cheap); red under an hour.
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useI18n, useTheme, type TextTone } from '@montra/core';

export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function isOfferExpired(respondBy: string | null | undefined, now: number): boolean {
  if (!respondBy) return false;
  const deadline = new Date(respondBy).getTime();
  return Number.isFinite(deadline) && deadline <= now;
}

export function OfferCountdown({ respondBy }: { respondBy: string | null | undefined }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const now = useNow();

  let text: string;
  let tone: TextTone = 'muted';
  if (!respondBy) {
    text = t('factory.offers.noDeadline');
  } else {
    const ms = new Date(respondBy).getTime() - now;
    if (!Number.isFinite(ms) || ms <= 0) {
      text = t('factory.offers.expired');
      tone = 'danger';
    } else {
      const total = Math.max(1, Math.floor(ms / 60_000));
      const days = Math.floor(total / 1440);
      const hours = Math.floor((total % 1440) / 60);
      const minutes = total % 60;
      text =
        days > 0
          ? t('factory.offers.timeLeftDays', { days, hours })
          : hours > 0
            ? t('factory.offers.timeLeftHours', { hours, minutes })
            : t('factory.offers.timeLeftMinutes', { minutes });
      tone = total < 60 ? 'danger' : total < 240 ? 'warning' : 'muted';
    }
  }

  const color = tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.textMuted;
  return (
    <View style={styles.row} accessible accessibilityLabel={text}>
      <Icon name="time-outline" size={16} color={color} />
      <Text variant="caption" tone={tone}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
