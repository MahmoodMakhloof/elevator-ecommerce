/**
 * The way in for a technician or a company that is not verified yet, said once per screen (Home,
 * account tab, provider area): what verification brings and one button. After applying it says the
 * review is running and what helps meanwhile (photos of past work); turned down, it gives the
 * reviewer's reason and the way to send it again. Nothing for guests, customers and verified accounts.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Icon, Text, elevation, useI18n, useTheme, type IconName } from '@montra/core';
import type { ProStatus } from './useProStatus';

const POINTS = ['jobs', 'badge', 'prices'] as const;

/** `quiet`: another button on the screen is the filled one. `compact`: one line, on a Home that belongs to the work. */
export function VerifyCard({ pro, quiet = false, compact = false }: { pro: ProStatus; quiet?: boolean; compact?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const { role, state } = pro;
  if (!role || !pro.ready || state === 'verified') return null;

  const apply = () => router.push('/settings/verification');
  const look: { icon: IconName; bg: string; fg: string; title: string; body?: string } =
    state === 'pending'
      ? { icon: 'time-outline', bg: c.signalSoft, fg: c.signalSoftText, title: t('account.verifyCard.pending.title'), body: t('account.verifyCard.pending.body') }
      : state === 'rejected'
        ? { icon: 'alert-circle-outline', bg: c.dangerSoft, fg: c.danger, title: t('account.verifyCard.rejected.title'), body: pro.reason ?? t('account.verifyCard.rejected.body') }
        : { icon: 'shield-checkmark-outline', bg: c.actionSoft, fg: c.actionText, title: t(`account.verifyCard.${role}.title`) };

  const tile = (
    <View style={[styles.tile, { backgroundColor: look.bg, borderRadius: theme.radius.md }]}>
      <Icon name={look.icon} size={22} color={look.fg} />
    </View>
  );
  if (compact)
    return (
      <View style={[styles.slim, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        {tile}
        <View style={styles.flex}>
          <Text variant="bodyStrong" style={styles.slimTitle} numberOfLines={2}>
            {look.title}
          </Text>
          {state === 'rejected' && look.body ? (
            <Text variant="small" tone="muted" numberOfLines={2}>
              {look.body}
            </Text>
          ) : null}
        </View>
        <Button
          size="sm"
          label={t(`account.verifyCard.short.${state}`)}
          variant={quiet || state === 'pending' ? 'actionOutline' : 'primary'}
          onPress={state === 'pending' ? () => router.push('/provider/works') : apply}
        />
      </View>
    );

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <View style={styles.head}>
        {tile}
        <View style={styles.flex}>
          <Text variant="bodyStrong" style={styles.title} accessibilityRole="header">
            {look.title}
          </Text>
          {look.body ? (
            <Text variant="small" tone="muted">
              {look.body}
            </Text>
          ) : null}
        </View>
      </View>
      {state === 'none' ? (
        <View style={styles.points}>
          {POINTS.map((p) => (
            <View key={p} style={styles.point}>
              <Icon name="checkmark" size={18} color={c.success} />
              <Text variant="small" style={[styles.flex, { color: c.text }]}>
                {t(`account.verifyCard.${role}.${p}`)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {state === 'pending' ? (
        <>
          <Button label={t('account.verifyCard.pending.works')} variant="actionOutline" icon="images-outline" fullWidth onPress={() => router.push('/provider/works')} />
          <Pressable onPress={apply} accessibilityRole="link" style={styles.link}>
            <Text variant="label" tone="link" center>
              {t('account.verifyCard.pending.view')}
            </Text>
          </Pressable>
        </>
      ) : (
        <Button
          label={state === 'rejected' ? t('account.verifyCard.rejected.action') : t(`account.verifyCard.${role}.action`)}
          variant={quiet ? 'actionOutline' : 'primary'}
          fullWidth
          onPress={apply}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  slim: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  slimTitle: { fontWeight: '700', lineHeight: 22 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  title: { fontSize: 16, fontWeight: '700' },
  points: { gap: 8 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { minHeight: 44, justifyContent: 'center', marginVertical: -4 },
});
