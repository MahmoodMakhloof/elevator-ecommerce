/**
 * OWNER: agent "business-factory-shared".
 * «الفلوس» hero (v2, the screen's one raised surface): where I stand with Montra
 * as one big number (Price, Latin, LTR), what it means, and — when invoiced dues
 * are unpaid — the screen's one primary action «ادفع المستحقات», which opens the
 * oldest unpaid invoice (receipt upload / pay from held money live there).
 * A zero balance is not always "nothing going on": when held customer money
 * covers the dues we say so, otherwise «الفاتورة القادمة 900» next to «مُسوّى»
 * reads like a bug.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Price, Text, cabinApi, useI18n, useTheme } from '@montra/core';
import { Surface } from '../business/dense/Surface';
import { space } from '../business/dense/tokens';
import { usePlatformMoney } from './money';

/** Oldest due date first; invoices without a due date last (never NaN in the comparator). */
export function byDueDate(a: { dueDate: string | null }, b: { dueDate: string | null }): number {
  const ta = a.dueDate ? Date.parse(a.dueDate) : NaN;
  const tb = b.dueDate ? Date.parse(b.dueDate) : NaN;
  const fa = Number.isFinite(ta);
  const fb = Number.isFinite(tb);
  if (fa && fb) return ta - tb;
  return fa ? -1 : fb ? 1 : 0;
}

/** The hero's direction and number (shared with the breakdown so it does not repeat it). */
export function heroAmount(p: cabinApi.AccountPosition): number {
  return p.netDirection === 'YOU_OWE_PLATFORM' ? p.youOwePlatform : p.netDirection === 'PLATFORM_OWES_YOU' ? p.platformOwesYou : 0;
}

export function isNettedOut(p: cabinApi.AccountPosition): boolean {
  return p.youOwePlatform === 0 && p.duesOutstanding > 0;
}

export function PositionHero({ position, isFactory, canPay = true }: { position: cabinApi.AccountPosition; isFactory: boolean; canPay?: boolean }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const money = usePlatformMoney();
  const netted = isNettedOut(position);
  const dir = position.netDirection;

  const label = dir === 'YOU_OWE_PLATFORM' ? t('shared.finance.statYouOwe') : dir === 'PLATFORM_OWES_YOU' ? t('shared.finance.statOwedToYou') : t('shared.finance.settled');
  const amount = heroAmount(position);

  const hint =
    dir === 'YOU_OWE_PLATFORM'
      ? t('shared.finance.youOweHint')
      : dir === 'PLATFORM_OWES_YOU'
        ? netted
          ? t('shared.finance.platformOwesNettedHint', { dues: money(position.duesOutstanding) })
          : t(isFactory ? 'shared.finance.platformOwesHintFactory' : 'shared.finance.platformOwesHint')
        : netted
          ? t('shared.finance.settledNettedHint', { dues: money(position.duesOutstanding), held: money(position.heldForYou) })
          : t('shared.finance.settledHint');

  // Oldest due first: that is the one blocking new work.
  const firstUnpaid = [...position.unpaidInvoices].sort(byDueDate)[0];

  return (
    <Surface level={2} style={styles.wrap}>
      <View style={styles.body} accessibilityLiveRegion="polite">
        <Text variant="small" tone="muted">
          {t('shared.finance.positionLabel')}
        </Text>
        <Text variant="bodyStrong" accessibilityRole="header">
          {label}
        </Text>
        <Price
          amount={amount}
          currency={cabinApi.PLATFORM_CURRENCY}
          variant="display"
          style={{ color: dir === 'PLATFORM_OWES_YOU' ? colors.success : colors.text }}
          currencyStyle={{ fontSize: 13 }}
        />
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
        {position.creditBlocked ? (
          <Text variant="label" tone="danger" accessibilityRole="alert">
            {t('shared.finance.creditBlocked')}
          </Text>
        ) : null}
        {position.creditLimit !== null && position.creditLimit > 0 ? (
          <Text variant="small" tone="muted" tabular>
            {t('shared.finance.creditUsage', { percent: position.creditUsedPercent, limit: money(position.creditLimit) })}
          </Text>
        ) : null}
      </View>
      {canPay && firstUnpaid ? (
        <Button
          label={t('shared.finance.payDues')}
          icon="card-outline"
          variant="electric"
          size="lg"
          fullWidth
          onPress={() => router.push({ pathname: '/account/invoices/[id]', params: { id: firstUnpaid.id } })}
        />
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.s16, padding: space.s20 },
  body: { gap: space.s4 },
});
