/**
 * OWNER: agent "business-factory-shared".
 * The one sentence that answers "where do I stand with Montra?" — mirrors the
 * trader portal's PositionHero. A zero balance is not always "nothing going
 * on": when held customer money covers the dues we say so, otherwise
 * «الفاتورة القادمة ٩٠٠» next to «مُسوّى» reads like a bug.
 */

import { StyleSheet, View } from 'react-native';
import { Icon, Text, useI18n, useTheme, type cabinApi } from '@montra/core';
import { usePlatformMoney } from './money';

export function isNettedOut(p: cabinApi.AccountPosition): boolean {
  return p.youOwePlatform === 0 && p.duesOutstanding > 0;
}

export function PositionHero({ position, isFactory }: { position: cabinApi.AccountPosition; isFactory: boolean }) {
  const { t } = useI18n();
  const { colors, radius, spacing } = useTheme();
  const money = usePlatformMoney();
  const netted = isNettedOut(position);
  const dir = position.netDirection;

  const sentence =
    dir === 'YOU_OWE_PLATFORM'
      ? t('shared.finance.youOwe', { amount: money(position.youOwePlatform) })
      : dir === 'PLATFORM_OWES_YOU'
        ? t('shared.finance.platformOwes', { amount: money(position.platformOwesYou) })
        : t('shared.finance.settled');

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

  const palette =
    dir === 'YOU_OWE_PLATFORM'
      ? { bg: colors.warningSoft, fg: colors.warning }
      : dir === 'PLATFORM_OWES_YOU'
        ? { bg: colors.successSoft, fg: colors.success }
        : { bg: colors.card, fg: colors.textMuted };

  return (
    <View
      style={[styles.wrap, { backgroundColor: palette.bg, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg }]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.head}>
        <Icon name={dir === 'SETTLED' ? 'checkmark-circle-outline' : 'wallet-outline'} color={palette.fg} size={26} />
        <Text variant="caption">{t('shared.finance.positionLabel')}</Text>
      </View>
      <Text variant="title" accessibilityRole="header">
        {sentence}
      </Text>
      <Text variant="body">{hint}</Text>
      {position.creditBlocked ? (
        <Text variant="bodyStrong" tone="danger">
          {t('shared.finance.creditBlocked')}
        </Text>
      ) : null}
      {position.creditLimit !== null && position.creditLimit > 0 ? (
        <Text variant="caption">
          {t('shared.finance.creditUsage', { percent: position.creditUsedPercent, limit: money(position.creditLimit) })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
