/**
 * «فني فوري» on the technician side: pending offers with a countdown plus my
 * active instant jobs. Polls every 5 s while the screen is focused. Accepting
 * is first come: a lost race says so plainly.
 */

import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { DuesBanner } from './DuesBanner';
import { Badge, Button, Card, Divider, ListItem, Text, apiErrorMessage, localizedName, placeLabel, servicesApi, toast, useApi, useI18n, usePolling, useJobEvents, pollMs } from '@montra/core';

/** Seconds left until `iso`, ticking each second (offset from the server clock so a wrong phone clock does not matter). */
export function useCountdown(iso: string | null | undefined, serverTime?: string): number {
  const [offset] = useState(() => (serverTime ? new Date(serverTime).getTime() - Date.now() : 0));
  const calc = useCallback(() => (iso ? Math.max(0, Math.round((new Date(iso).getTime() - (Date.now() + offset)) / 1000)) : 0), [iso, offset]);
  const [n, setN] = useState(calc);
  useEffect(() => {
    setN(calc());
    const timer = setInterval(() => setN(calc()), 1000);
    return () => clearInterval(timer);
  }, [calc]);
  return n;
}

export const fmtSeconds = (n: number): string => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
export const ETA_CHOICES = [15, 30, 45, 60, 90, 120];

function PendingCard({ item, serverTime, onDone }: { item: servicesApi.InstantPending; serverTime: string; onDone: () => void }) {
  const { t, locale } = useI18n();
  const left = useCountdown(item.offerExpiresAt, serverTime);
  const [eta, setEta] = useState(30);
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  if (left <= 0) return null;
  const accept = async () => {
    setBusy('accept');
    try {
      await servicesApi.instantAccept(item.id, eta);
      toast.success(t('services.instant.provider.accepted'));
      router.push({ pathname: '/provider/instant/[id]', params: { id: item.id } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.instant.provider.gone')));
      onDone();
    } finally {
      setBusy(null);
    }
  };
  const decline = async () => {
    setBusy('decline');
    try {
      await servicesApi.instantDecline(item.id);
    } catch {
      // the next poll shows the truth
    } finally {
      setBusy(null);
      onDone();
    }
  };
  return (
    <Card style={styles.gap}>
      <View style={styles.between}>
        <View style={styles.flex}>
          <Badge label={t('services.instant.provider.badge')} tone="electric" />
          <Text variant="label" accessibilityRole="header">{item.title}</Text>
          <Text variant="caption" tone="muted">
            {[localizedName(item.category, locale), item.distanceKm != null ? t('services.instant.provider.km', { km: item.distanceKm.toFixed(1) }) : placeLabel(item, locale)].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Badge label={fmtSeconds(left)} tone="neutral" />
      </View>
      <View style={styles.wrap}>
        <Text variant="caption" tone="muted">{t('services.instant.provider.arriveIn')}</Text>
        {ETA_CHOICES.map((m) => (
          <Button key={m} label={t('services.instant.provider.minutes', { minutes: m })} size="sm" variant={eta === m ? 'primary' : 'outline'} onPress={() => setEta(m)} />
        ))}
      </View>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label={t('services.instant.provider.accept')} variant="electric" fullWidth loading={busy === 'accept'} disabled={busy !== null} onPress={() => void accept()} />
        </View>
        <View style={styles.flex}>
          <Button label={t('services.instant.provider.decline')} variant="outline" fullWidth disabled={busy !== null} onPress={() => void decline()} />
        </View>
      </View>
    </Card>
  );
}

export function InstantInbox({ enabled, focused }: { enabled: boolean; focused: boolean }) {
  const { t, locale } = useI18n();
  const pending = useApi((signal) => servicesApi.instantPending(signal), [], { enabled });
  const active = useApi((signal) => servicesApi.instantActive(signal), [], { enabled });
  const refreshPending = pending.refresh;
  const refreshActive = active.refresh;
  const refreshAll = useCallback(() => {
    void refreshPending();
    void refreshActive();
  }, [refreshPending, refreshActive]);
  const { live } = useJobEvents(enabled && focused, refreshAll);
  usePolling(refreshAll, pollMs(live, 5_000), enabled && focused);

  const offers = pending.data?.items ?? [];
  const mine = (active.data?.items ?? []).filter((a) => a.state !== 'PAID' && a.state !== 'SETTLED');
  const dues = pending.data?.dues ?? active.data?.dues ?? null;
  if (!offers.length && !mine.length && !(dues && dues.open > 0)) return null;
  return (
    <View style={styles.gap} accessibilityLiveRegion="polite">
      <DuesBanner dues={dues} />
      {offers.map((o) => (
        <PendingCard key={o.id} item={o} serverTime={pending.data!.serverTime} onDone={refreshAll} />
      ))}
      {mine.length ? (
        <Card padded={false}>
          {mine.map((a, i) => (
            <View key={a.id}>
              {i > 0 ? <Divider /> : null}
              <ListItem
                leading="flash-outline"
                title={a.title}
                subtitle={`${localizedName(a.category, locale)} · ${t(`services.instant.provider.state.${a.state}`)}`}
                chevron
                onPress={() => router.push({ pathname: '/provider/instant/[id]', params: { id: a.id } })}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1, gap: 4 },
});
