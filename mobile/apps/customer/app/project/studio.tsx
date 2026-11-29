/**
 * OWNER: agent "customer-projects" — Cabin Studio in a WebView (`${config.webUrl}/studio`).
 * Params: none (the studio keeps the current design in the page's own local storage).
 *
 * The studio is ~15k lines of three.js on the web (frontend-client/app/studio);
 * we host it instead of porting it.
 *
 * SESSION HANDOFF (chosen design)
 * - The web storefront authenticates with an httpOnly cookie on the API host
 *   (montra_access_token, X-Montra-App: client). JS cannot set that cookie, so
 *   "inject a cookie" does not work. The backend however also accepts
 *   `Authorization: Bearer` when no cookie is present, and CORS allows that
 *   header from the storefront origin.
 * - Designing works for guests; only save / share / export / order need an
 *   account. So:
 *   1. Guests get the studio as-is (plus a tiny `window.__MONTRA_APP__` marker).
 *   2. Signed-in users get a script injected with
 *      `injectedJavaScriptBeforeContentLoaded` that, only on the storefront
 *      origin, wraps XMLHttpRequest/fetch to add the Bearer header to requests
 *      for the API origin (config.apiUrl) — see studioBridge.ts. The token is
 *      never in a URL (no query, no fragment), cookie or web storage; it lives
 *      in a closure. The web's `/auth/me` then sees the user, so save and
 *      ordering on /design-cabin/review work unchanged.
 *   3. When the page navigates to /login or /register (its auth gate, or a 401
 *      redirect) we cancel the navigation and open the NATIVE sign-in; after
 *      sign-in the WebView remounts with the new session (the design survives
 *      in the page's local storage).
 *   4. /cabin-orders/:id (where the web review page lands after ordering) opens
 *      the native cabin order screen; other storefront pages and foreign links
 *      open in the system browser.
 *   5. Bridge for a future web hook (CHANGE_REQUESTS.md): the page may post
 *      `order-request {designId}` so the order is completed natively
 *      (POST /cabin/designs/:id/submit), `order-created`, `design-saved`,
 *      `auth-required`, `close`. Messages are accepted only from the storefront origin.
 * - Trade-off: the token exists inside the storefront page's JS context while
 *   the studio is open. It is limited to our own origin and API host; the
 *   CHANGE_REQUESTS entry proposes a short-lived, studio-scoped token to shrink this.
 * - Limitation: if EXPO_PUBLIC_API_URL differs from the storefront's
 *   NEXT_PUBLIC_API_URL (e.g. staging app vs production web) no header is
 *   added and the studio behaves as for a guest.
 *
 * Offline / errors: load errors and 5xx show ErrorState with retry. Back
 * (header, iOS swipe, Android hardware back) goes back inside the WebView
 * first via the `beforeRemove` listener; the close button always leaves.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, Stack, useNavigation, type Href } from 'expo-router';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import Constants from 'expo-constants';
import { ErrorState, Icon, Loading, Screen, config, toast, useI18n, useSession, useTheme } from '@montra/core';
import { requireAuth } from '../../src/lib/auth';
import { buildStudioInjection, classifyStudioUrl, parseStudioMessage } from '../../src/features/projects/cabin/studioBridge';
import { OrderDesignSheet } from '../../src/features/projects/cabin/OrderDesignSheet';

const STUDIO_PATH = '/studio';
const RETURN_TO = '/project/studio';

export default function ProjectStudioScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const navigation = useNavigation();
  const token = useSession((s) => s.token);
  const webRef = useRef<WebView | null>(null);
  const canGoBackRef = useRef(false);
  const leavingRef = useRef(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [orderDesignId, setOrderDesignId] = useState<string | null>(null);

  const webOrigin = useMemo(() => {
    try {
      return new URL(config.webUrl).origin;
    } catch {
      return config.webUrl;
    }
  }, []);

  const injection = useMemo(
    () =>
      buildStudioInjection({
        token,
        apiUrl: config.apiUrl,
        webOrigin,
        locale,
        platform: Platform.OS,
        appVersion: String(Constants?.expoConfig?.version ?? ''),
      }),
    [token, webOrigin, locale],
  );

  const leave = useCallback(() => {
    leavingRef.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/projects' as Href);
  }, []);

  // Back = browser back inside the studio first, then leave the screen.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e: { preventDefault: () => void }) => {
      if (leavingRef.current || !canGoBackRef.current) return;
      e.preventDefault();
      webRef.current?.goBack();
    });
    return unsubscribe;
  }, [navigation]);

  const askSignIn = useCallback(() => {
    if (!requireAuth(RETURN_TO)) return;
    // Already signed in but the page still asked: the session may have just
    // changed; remount so the fresh token is injected.
    setNonce((n) => n + 1);
  }, []);

  const onShouldStart = useCallback(
    (req: { url: string; isTopFrame?: boolean }) => {
      if (req.isTopFrame === false) return true;
      const nav = classifyStudioUrl(req.url, webOrigin);
      switch (nav.kind) {
        case 'allow':
          return true;
        case 'signIn':
          askSignIn();
          return false;
        case 'cabinOrder':
          leavingRef.current = true;
          router.replace({ pathname: '/project/cabin-orders/[id]', params: { id: nav.id } });
          return false;
        case 'cabinOrders':
          leavingRef.current = true;
          router.replace('/project/cabin-orders');
          return false;
        case 'close':
          leave();
          return false;
        case 'external':
          void Linking.openURL(nav.url).catch(() => toast.error(t('projects.studio.cannotOpen')));
          return false;
        default:
          return false;
      }
    },
    [webOrigin, askSignIn, leave, t],
  );

  const onMessage = useCallback(
    (event: { nativeEvent: { data: string; url?: string } }) => {
      // Only the storefront may drive the app.
      if (event.nativeEvent.url) {
        let origin = '';
        try {
          origin = new URL(event.nativeEvent.url).origin;
        } catch {
          return;
        }
        if (origin !== webOrigin) return;
      }
      const msg = parseStudioMessage(event.nativeEvent.data);
      if (!msg) return;
      switch (msg.type) {
        case 'order-request':
          if (requireAuth(RETURN_TO)) setOrderDesignId(msg.designId);
          break;
        case 'order-created':
          leavingRef.current = true;
          router.replace({ pathname: '/project/cabin-orders/[id]', params: { id: msg.orderId } });
          break;
        case 'design-saved':
          toast.success(t('projects.studio.saved'));
          break;
        case 'auth-required':
          askSignIn();
          break;
        case 'close':
          leave();
          break;
      }
    },
    [webOrigin, askSignIn, leave, t],
  );

  const header = (
    <Stack.Screen
      options={{
        title: t('projects.screens.studio'),
        gestureEnabled: !canGoBack,
        headerRight: () => (
          <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel={t('projects.studio.close')} hitSlop={12} style={styles.headerBtn}>
            <Icon name="close" size={24} color={theme.colors.primary} />
          </Pressable>
        ),
      }}
    />
  );

  if (failed) {
    return (
      <Screen>
        {header}
        <ErrorState
          message={t('projects.studio.loadFailed')}
          onRetry={() => {
            setFailed(false);
            setNonce((n) => n + 1);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      {header}
      <WebView
        // A new session (sign-in/out) must re-run the injected script: remount.
        key={`${token ? 'auth' : 'guest'}-${token?.slice(-8) ?? ''}-${nonce}`}
        ref={webRef}
        source={{ uri: `${config.webUrl}${STUDIO_PATH}` }}
        originWhitelist={['https://*', 'http://*', 'about:*', 'blob:*', 'data:*', 'tel:*', 'mailto:*', 'whatsapp:*']}
        injectedJavaScriptBeforeContentLoaded={injection}
        injectedJavaScriptBeforeContentLoadedForMainFrameOnly
        onShouldStartLoadWithRequest={onShouldStart}
        onOpenWindow={(e: { nativeEvent: { targetUrl: string } }) => {
          const url = e.nativeEvent.targetUrl;
          if (/^https?:/i.test(url)) void Linking.openURL(url);
        }}
        onNavigationStateChange={(s: { canGoBack: boolean }) => {
          canGoBackRef.current = s.canGoBack;
          setCanGoBack(s.canGoBack);
        }}
        onMessage={onMessage}
        onError={() => setFailed(true)}
        onHttpError={(e: { nativeEvent: { statusCode: number } }) => {
          if (e.nativeEvent.statusCode >= 500) setFailed(true);
        }}
        startInLoadingState
        renderLoading={() => (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }]}>
            <Loading label={t('projects.studio.loading')} />
          </View>
        )}
        applicationNameForUserAgent="MontraApp"
        javaScriptEnabled
        domStorageEnabled
        allowsBackForwardNavigationGestures
        pullToRefreshEnabled={false}
        setBuiltInZoomControls={false}
        allowsInlineMediaPlayback
        style={{ flex: 1, backgroundColor: theme.colors.background }}
      />
      <OrderDesignSheet designId={orderDesignId} onClose={() => setOrderDesignId(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({ headerBtn: { padding: 8, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' } });
