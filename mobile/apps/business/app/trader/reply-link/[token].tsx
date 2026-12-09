/**
 * OWNER: agent "business-trader" — The signed reply link (`<site>/r/<token>`, the WhatsApp «رد على الطلب»
 * button) opened as an APP LINK (+native-intent maps /r/<token> here).
 *
 * Signed in as the trader the link was sent to → resolve the token (GET /trader/market/reply-link/:token)
 * and replace this screen with the in-app request screen (`/trader/request/<id>`), where the offer is sent
 * with the account (uploads, quota, everything). Anything else (signed out, another account's link, expired
 * or closed link, offline) → the light web reply page, which explains each case itself. The page is opened
 * in the in-app browser, which never routes back into the app, so there is no loop.
 */

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Button, Screen, Text, config, marketApi, useI18n, useSession, useTheme } from '@montra/core';
import { space } from '../../../src/features/business/dense/tokens';

export default function ReplyLinkScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const { token } = useLocalSearchParams<{ token: string }>();
  const status = useSession((s) => s.status);
  const [fallback, setFallback] = useState(false);
  const ran = useRef(false);

  const webUrl = `${config.webUrl}/r/${encodeURIComponent(String(token ?? ''))}`;
  const openWeb = () => void WebBrowser.openBrowserAsync(webUrl).catch(() => undefined);

  useEffect(() => {
    if (status === 'loading' || ran.current) return;
    ran.current = true;
    const tk = String(token ?? '');
    if (status !== 'signedIn' || !tk) {
      setFallback(true);
      openWeb();
      return;
    }
    marketApi
      .traderResolveReplyLink(tk)
      .then(({ requestId }) => router.replace(`/trader/request/${requestId}`))
      .catch(() => {
        setFallback(true);
        openWeb();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, token]);

  return (
    <Screen>
      <Stack.Screen options={{ title: t('trader.screens.replyLink') }} />
      {fallback ? (
        <View style={{ gap: space.s12, paddingTop: space.s24 }}>
          <Text variant="body">{t('trader.replyLink.fallback')}</Text>
          <Button label={t('trader.replyLink.openPage')} icon="open-outline" variant="electric" size="lg" fullWidth onPress={openWeb} />
          <Button label={t('trader.replyLink.home')} variant="ghost" fullWidth onPress={() => router.replace('/')} />
        </View>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      )}
    </Screen>
  );
}
