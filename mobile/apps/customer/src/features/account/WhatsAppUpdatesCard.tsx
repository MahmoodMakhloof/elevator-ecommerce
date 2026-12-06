/**
 * «متابعة الطلبات على واتساب» — the app twin of the web WhatsAppLinkCard:
 * POST /client/whatsapp/link-code gives a 15-minute code that the customer
 * sends FROM their WhatsApp to the Montra number (wa.me link prefilled); the
 * card polls every 15 s until the chat is linked. Linked: updates switch and
 * unlink. Hidden when the channel is off (or the account is not a customer:
 * the API answers 403 and the card stays hidden).
 */

import { useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Switch, View } from 'react-native';
import {
  Button,
  Card,
  Icon,
  Text,
  apiErrorMessage,
  formatPhone,
  storeApi,
  toast,
  useApi,
  useI18n,
  usePolling,
  useTheme,
} from '@montra/core';

type LinkCode = Awaited<ReturnType<typeof storeApi.createCustomerWhatsAppLinkCode>>;

export function WhatsAppUpdatesCard() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const { data: status, setData, reload } = useApi((signal) => storeApi.customerWhatsApp(signal), []);
  const [code, setCode] = useState<LinkCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const expired = !!code && new Date(code.expiresAt).getTime() <= now;

  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [code]);

  usePolling(
    async () => {
      const next = await storeApi.customerWhatsApp();
      if (next.linked || !next.available) {
        setData(next);
        setCode(null);
        if (next.linked) toast.success(t('account.whatsapp.linked'));
      }
    },
    15_000,
    !!code && !expired,
  );

  if (!status || (!status.available && !status.linked)) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('account.whatsapp.failed')));
      void reload();
    } finally {
      setBusy(false);
    }
  };

  const openWa = (url: string) => Linking.openURL(url).catch(() => toast.info(t('account.whatsapp.cannotOpen')));

  const requestCode = () =>
    run(async () => {
      const next = await storeApi.createCustomerWhatsAppLinkCode();
      setNow(Date.now());
      setCode(next);
      await openWa(next.waLink);
    });

  const unlink = () =>
    Alert.alert(t('account.whatsapp.unlinkTitle'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('account.whatsapp.unlink'), style: 'destructive', onPress: () => void run(async () => setData(await storeApi.unlinkCustomerWhatsApp())) },
    ]);

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Icon name="logo-whatsapp" size={24} color={c.whatsapp} />
        <Text variant="subheading" accessibilityRole="header" style={styles.flex}>
          {t('account.whatsapp.title')}
        </Text>
      </View>
      <Text variant="small" tone="muted">
        {t('account.whatsapp.body')}
      </Text>
      {status.linked ? (
        <>
          <Text variant="body">
            {t('account.whatsapp.linkedTo', { phone: formatPhone(status.phone ? `+${status.phone.replace(/^\+/, '')}` : '') })}
          </Text>
          <View style={styles.row}>
            <Text variant="body" style={styles.flex}>
              {t('account.whatsapp.notify')}
            </Text>
            <Switch
              value={status.notify}
              disabled={busy}
              onValueChange={(v: boolean) => void run(async () => setData(await storeApi.setCustomerWhatsAppNotify(v)))}
              accessibilityRole="switch"
              accessibilityLabel={t('account.whatsapp.notify')}
              accessibilityState={{ checked: status.notify, disabled: busy }}
              trackColor={{ true: c.success, false: c.borderStrong }}
            />
          </View>
          <Button label={t('account.whatsapp.unlink')} variant="ghost" onPress={unlink} disabled={busy} />
        </>
      ) : code && !expired ? (
        <>
          <Text variant="small">{t('account.whatsapp.sendCode')}</Text>
          <Text variant="title" center tabular selectable style={styles.code} accessibilityLabel={code.code.split('').join(' ')}>
            {code.code}
          </Text>
          <Button label={t('account.whatsapp.open')} variant="whatsapp" icon="logo-whatsapp" onPress={() => void openWa(code.waLink)} fullWidth />
          <Text variant="small" tone="muted" center accessibilityLiveRegion="polite">
            {t('account.whatsapp.waiting')}
          </Text>
        </>
      ) : (
        <Button label={t('account.whatsapp.link')} variant="outline" icon="logo-whatsapp" loading={busy} onPress={() => void requestCode()} fullWidth />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  flex: { flex: 1 },
  code: { letterSpacing: 4, writingDirection: 'ltr' },
});
