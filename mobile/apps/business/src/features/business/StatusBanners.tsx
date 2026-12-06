/**
 * Top-of-inbox banners (portal parity: VerificationStatusBanner + CreditStatusBanner):
 * «حسابك غير موثّق بعد — العملاء لا يرون عروضك» with a support link, and the credit
 * state (orders paused / close to the limit) with «سدّد المستحق» for money roles.
 * Reads GET /traders/me; re-read whenever the inbox regains focus. A failed read
 * hides the banners (non-critical, like the portal).
 */

import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Button, Icon, Text, cabinApi, formatMoney, traderApi, useApi, useI18n, useTheme } from '@montra/core';
import { Surface } from './dense/Surface';
import { space } from './dense/tokens';
import { creditState, isUnverified } from './accountStatus';

export function StatusBanners({ factory, money }: { factory: boolean; money: boolean }) {
  const { t, locale } = useI18n();
  const c = useTheme().colors as unknown as Record<string, string>;
  const profile = useApi((signal) => traderApi.getCompanyProfile(signal), []);
  const refresh = profile.refresh;
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const p = profile.data;
  const unverified = isUnverified(p);
  const credit = money ? creditState(p) : null;
  if (!unverified && !credit) return null;
  const fmt = (n: number) => formatMoney(n, cabinApi.PLATFORM_CURRENCY, null, locale);
  const financeTab = factory ? '/(factory)/finance' : '/(trader)/finance';

  return (
    <View style={styles.stack}>
      {credit ? (
        <Banner
          icon={credit.kind === 'blocked' ? 'alert-circle' : 'warning-outline'}
          color={credit.kind === 'blocked' ? c.danger : c.warning}
          title={credit.kind === 'blocked' ? t('business.banners.blockedTitle') : t('business.banners.nearTitle')}
          body={
            credit.kind === 'blocked'
              ? t('business.banners.blockedBody', { balance: fmt(credit.balance) })
              : t('business.banners.nearBody', { percent: `${Math.round(Math.min(credit.ratio, 1) * 100)}%` })
          }
          action={credit.kind === 'blocked' ? t('business.banners.payNow') : t('business.banners.viewAccount')}
          onAction={() => router.push(financeTab)}
          alert
        />
      ) : null}
      {unverified ? (
        <Banner
          icon="time-outline"
          color={c.warning}
          title={t('business.banners.unverifiedTitle')}
          body={factory ? t('business.banners.unverifiedBodyFactory') : t('business.banners.unverifiedBody')}
          action={t('business.banners.contactSupport')}
          onAction={() => router.push('/account/support')}
        />
      ) : null}
    </View>
  );
}

function Banner({
  icon,
  color,
  title,
  body,
  action,
  onAction,
  alert,
}: {
  icon: 'alert-circle' | 'warning-outline' | 'time-outline';
  color: string;
  title: string;
  body: string;
  action: string;
  onAction: () => void;
  alert?: boolean;
}) {
  return (
    <Surface style={styles.banner}>
      <View style={styles.row} accessibilityRole={alert ? 'alert' : 'summary'} accessibilityLiveRegion="polite">
        <Icon name={icon} size={20} color={color} />
        <View style={styles.flex}>
          <Text variant="label">{title}</Text>
          <Text variant="small" tone="muted">
            {body}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button label={action} size="sm" variant="outline" onPress={onAction} />
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.s12 },
  banner: { gap: space.s12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s12 },
  flex: { flex: 1, gap: space.s4 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
});
