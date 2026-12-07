/**
 * «ادفع قبل …» (v10 buyer #1/#2): the deadline after which an order waiting for
 * its transfer is cancelled by the server (`paymentDueAt`; null → nothing shown).
 * A live countdown; red in the last 3 hours, a plain notice once it passed
 * (the server cancels on its next sweep, the page refreshes on its own).
 */

import { StyleSheet, View } from 'react-native';
import { Icon, Text, formatDate, useCountdown, useI18n, useTheme } from '@montra/core';

const URGENT_MS = 3 * 3_600_000;

export function PaymentDueBanner({ dueAt }: { dueAt: string | null | undefined }) {
  if (!dueAt || Number.isNaN(new Date(dueAt).getTime())) return null;
  return <Countdown dueAt={dueAt} />;
}

function Countdown({ dueAt }: { dueAt: string }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const cd = useCountdown(dueAt);
  const urgent = cd.done || new Date(dueAt).getTime() - Date.now() <= URGENT_MS;
  const fg = urgent ? c.danger : c.warning;
  const left = cd.days > 0 ? t('buyer.due.leftDays', { count: cd.days, time: cd.text }) : t('buyer.due.remainingTime', { time: cd.text });
  return (
    <View
      style={[styles.box, { backgroundColor: urgent ? c.dangerSoft : c.warningSoft, borderRadius: theme.radius.lg }]}
      accessibilityRole="alert"
      accessibilityLabel={cd.done ? t('buyer.due.passed') : `${t('buyer.due.payBefore', { date: formatDate(dueAt, locale, true) })}. ${left}`}
    >
      <Icon name="time-outline" size={20} color={fg} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" style={{ color: fg }}>
          {cd.done ? t('buyer.due.passed') : t('buyer.due.payBefore', { date: formatDate(dueAt, locale, true) })}
        </Text>
        {cd.done ? (
          <Text variant="caption" style={{ color: fg }}>
            {t('buyer.due.passedHint')}
          </Text>
        ) : (
          <Text variant="caption" tabular style={{ color: fg }}>
            {left}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  flex: { flex: 1, gap: 2 },
});
