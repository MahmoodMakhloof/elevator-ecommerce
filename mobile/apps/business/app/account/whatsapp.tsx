/**
 * OWNER: agent "business-factory-shared" — Link the business WhatsApp number.
 *
 * Backend flow (whatsapp-link.service.ts): POST /trader/whatsapp/link-code issues a
 * 15-minute code; the trader sends it FROM their own WhatsApp to the Montra number
 * (the returned wa.me link pre-fills the message), and that inbound message links
 * the chat. So this screen opens WhatsApp, then polls the status every 15 s until
 * `linked` flips or the code expires — the same as the portal card.
 * One blue primary per state (link · open WhatsApp · new code); copy, cancel and
 * unlink are secondary (docs/DESIGN_PREMIUM.md ق١).
 */

import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Switch, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  copyToClipboard,
  apiErrorMessage,
  Button,
  Card,
  cabinApi,
  DetailSkeleton,
  ErrorState,
  formatDate,
  formatPhone,
  Icon,
  Screen,
  SectionHeader,
  Text,
  toast,
  useApi,
  useI18n,
  usePolling,
  useTheme,
} from '@montra/core';
import { confirmAction } from '../../src/features/shared/confirm';

export default function WhatsAppLinkScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data: status, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => cabinApi.getWhatsAppStatus(signal), []);
  const [code, setCode] = useState<cabinApi.WhatsAppLinkCode | null>(null);
  const [busy, setBusy] = useState<'code' | 'notify' | 'unlink' | null>(null);
  const [now, setNow] = useState(Date.now());

  const remainingMs = code ? new Date(code.expiresAt).getTime() - now : 0;
  const expired = !!code && remainingMs <= 0;

  // Countdown only while a code is on screen.
  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [code]);

  usePolling(
    async () => {
      const next = await cabinApi.getWhatsAppStatus();
      if (next.linked) {
        setData(next);
        setCode(null);
        toast.success(t('shared.whatsapp.linkedSuccess'));
      } else if (!next.available) {
        setData(next);
        setCode(null);
      }
    },
    15_000,
    !!code && !expired,
  );

  const requestCode = async () => {
    setBusy('code');
    try {
      const c = await cabinApi.createWhatsAppLinkCode();
      setNow(Date.now());
      setCode(c);
      await openWhatsApp(c.waLink);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('shared.whatsapp.actionError')));
      void reload();
    } finally {
      setBusy(null);
    }
  };

  const openWhatsApp = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      toast.info(t('shared.whatsapp.cannotOpen'));
    }
  };

  const toggleNotify = async (notify: boolean) => {
    setBusy('notify');
    try {
      setData(await cabinApi.setWhatsAppNotify(notify));
      toast.success(notify ? t('shared.whatsapp.notifyEnabled') : t('shared.whatsapp.notifyDisabled'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('shared.whatsapp.actionError')));
    } finally {
      setBusy(null);
    }
  };

  const unlink = async () => {
    const ok = await confirmAction({
      title: t('shared.whatsapp.unlinkTitle'),
      message: t('shared.whatsapp.unlinkBody'),
      confirmLabel: t('shared.whatsapp.unlinkConfirm'),
      destructive: true,
    });
    if (!ok) return;
    setBusy('unlink');
    try {
      setData(await cabinApi.unlinkWhatsApp());
      toast.success(t('shared.whatsapp.unlinked'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('shared.whatsapp.actionError')));
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('shared.screens.whatsapp') }} />
        <DetailSkeleton blocks={2} />
      </Screen>
    );
  }
  if (error && !status) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('shared.screens.whatsapp') }} />
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  if (!status) return null;

  const minutes = Math.floor(Math.max(remainingMs, 0) / 60000);
  const seconds = Math.floor((Math.max(remainingMs, 0) % 60000) / 1000);
  const timeLeft = `${minutes}:${String(seconds).padStart(2, '0')}`;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('shared.screens.whatsapp') }} />
      <Text variant="body">{t('shared.whatsapp.intro')}</Text>

      {status.linked ? (
        <Card style={styles.card}>
          <View style={styles.row}>
            <Icon name="logo-whatsapp" size={24} color={theme.colors.whatsapp} />
            <View style={styles.flex}>
              <Text variant="bodyStrong">{t('shared.whatsapp.linkedTo', { phone: formatPhone(status.phone ? `+${status.phone.replace(/^\+/, '')}` : '') })}</Text>
              {status.linkedAt ? <Text variant="caption">{t('shared.whatsapp.linkedSince', { date: formatDate(status.linkedAt, locale) })}</Text> : null}
            </View>
          </View>
          <View style={styles.row}>
            <Text variant="body" style={styles.flex}>
              {t('shared.whatsapp.notifyLabel')}
            </Text>
            <Switch
              value={status.notify}
              disabled={busy !== null}
              onValueChange={(v: boolean) => void toggleNotify(v)}
              accessibilityRole="switch"
              accessibilityLabel={t('shared.whatsapp.notifyLabel')}
              accessibilityState={{ checked: status.notify, disabled: busy !== null }}
              trackColor={{ true: theme.colors.success, false: theme.colors.borderStrong }}
            />
          </View>
          <Text variant="small">{t('shared.whatsapp.stopHint')}</Text>
          <Button label={t('shared.whatsapp.unlink')} variant="outline" icon="close-circle-outline" loading={busy === 'unlink'} onPress={unlink} />
        </Card>
      ) : !status.available ? (
        <Card style={styles.card}>
          <SectionHeader title={t('shared.whatsapp.unavailableTitle')} />
          <Text variant="body">{t('shared.whatsapp.unavailableBody')}</Text>
        </Card>
      ) : code ? (
        <Card style={styles.card}>
          <Text variant="label">{t('shared.whatsapp.codeLabel')}</Text>
          <Text variant="title" center style={styles.code} selectable accessibilityLabel={`${t('shared.whatsapp.codeLabel')}: ${code.code.split('').join(' ')}`}>
            {code.code}
          </Text>
          {expired ? (
            <>
              <Text variant="bodyStrong" tone="danger" center>
                {t('shared.whatsapp.expired')}
              </Text>
              <Button label={t('shared.whatsapp.regenerate')} variant="primary" size="lg" loading={busy === 'code'} onPress={requestCode} fullWidth />
            </>
          ) : (
            <>
              <Text variant="caption" center accessibilityLiveRegion="polite">
                {t('shared.whatsapp.waiting')} • {t('shared.whatsapp.expiresIn', { time: timeLeft })}
              </Text>
              <Button label={t('shared.whatsapp.openWhatsApp')} variant="primary" size="lg" icon="logo-whatsapp" onPress={() => void openWhatsApp(code.waLink)} fullWidth />
              <Button
                label={t('shared.whatsapp.copyCode')}
                variant="outline"
                icon="copy-outline"
                onPress={() => void copyToClipboard(code.code)}
                fullWidth
              />
              <SectionHeader title={t('shared.whatsapp.stepsTitle')} />
              <Text variant="body">1. {t('shared.whatsapp.step1')}</Text>
              <Text variant="body">2. {t('shared.whatsapp.step2')}</Text>
              <Text variant="body">3. {t('shared.whatsapp.step3')}</Text>
              {status.montraNumber ? (
                <Text variant="caption">{t('shared.whatsapp.sendTo', { number: formatPhone(`+${status.montraNumber.replace(/^\+/, '')}`) })}</Text>
              ) : null}
            </>
          )}
          <Button label={t('shared.whatsapp.cancel')} variant="ghost" onPress={() => setCode(null)} />
        </Card>
      ) : (
        <Button label={t('shared.whatsapp.link')} variant="primary" icon="logo-whatsapp" size="lg" loading={busy === 'code'} onPress={requestCode} fullWidth />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  code: { letterSpacing: 4, writingDirection: 'ltr' },
});
