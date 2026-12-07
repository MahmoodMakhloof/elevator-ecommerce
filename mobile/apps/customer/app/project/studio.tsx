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
 *   2. Signed-in users: before each (re)mount the app asks the API for a
 *      ONE-TIME, 10-minute, studio-scoped exchange token
 *      (POST /cabin/studio-token, backend cabin/studio-session.ts) and injects
 *      THAT — never the 30-day session token — with
 *      `injectedJavaScriptBeforeContentLoaded`. The script (storefront origin
 *      only, see studioBridge.ts) trades it at POST /auth/exchange for an
 *      httpOnly storefront cookie whose token only works on cabin routes and
 *      GET /auth/me for a few hours, and holds the page's API requests until
 *      that is done. The exchange token is never in a URL; page JS never sees
 *      a reusable credential. Guests: the script clears a leftover studio
 *      cookie (DELETE /auth/exchange) so a signed-out app shows a signed-out
 *      studio.
 *   3. The page drives the flows with bridge messages
 *      (frontend-client/lib/studio/app-bridge.ts → parseStudioMessage):
 *      - `auth-required` → the NATIVE sign-in; after sign-in the WebView
 *        remounts with the new session (the design survives in local storage).
 *        Loop guard: if the page asks again within AUTH_RETRY_WINDOW_MS of a
 *        reload-with-session (API URL mismatch, token the API rejects…), we do
 *        NOT reload again — we explain with a toast instead.
 *      - `order-request {designId}` → native confirm sheet (OrderDesignSheet,
 *        POST /cabin/designs/:id/submit), which opens the cabin order.
 *      - `design-saved` → a "saved" toast, delayed SAVED_TOAST_DELAY_MS and
 *        dropped if an `order-request` for the same design follows (an unsaved
 *        design is saved right before ordering: the user sees only the sheet).
 *      - `order-created {orderId}` → the native cabin order screen.
 *      - `close` → leave.
 *   4. URL interception is only a FALLBACK: Next.js client-side navigation
 *      never reaches onShouldStartLoadWithRequest. Full loads of /login,
 *      /register and /cabin-orders/:id still map to the native screens; other
 *      storefront pages and foreign links open in the system browser.
 *   5. Exports and printing (they do nothing inside a WebView): our injected
 *      script turns `<a download>` blob:/data: clicks into a `download` message
 *      (≤ 15 MB) that we save to the cache (expo-file-system) and open in the
 *      share sheet (expo-sharing), and `window.print()` into a `print` message
 *      printed with expo-print. Chosen over hiding the export menu because
 *      DXF/SVG/PNG exports are what installers send to workshops; only an
 *      over-size GLB fails, with a toast pointing to the website.
 *   Messages are accepted only from the storefront origin.
 * - If the token request fails (offline, old API) the studio opens as for a
 *   guest; the page's auth-required then hits the loop guard below.
 * - The studio session only authenticates cabin routes and GET /auth/me. The
 *   page must therefore never read a 401 from another storefront route as
 *   "signed out": in the app the web client does not jump to /login on a 401
 *   and the storefront's notification poller stays off (frontend-client
 *   lib/api/client.ts, components/NotificationAlerts.tsx). Before that fix the
 *   poller's 401 every 15 s reached us as a /login navigation, so a signed-in
 *   customer saw `sessionRejected` over and over and the WebView was reloaded
 *   about once a minute.
 * - The injected script never holds the page's requests longer than
 *   EXCHANGE_TIMEOUT_MS (studioBridge.ts); a 403 from /cabin/studio-token
 *   (account that is not a customer) shows `customerOnly` instead of reloading.
 * - Limitation: if EXPO_PUBLIC_API_URL differs from the storefront's
 *   NEXT_PUBLIC_API_URL (e.g. staging app vs production web) the cookie is
 *   set on the wrong API host and the studio behaves as for a guest.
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
import { ErrorState, Icon, Loading, Screen, config, isApiError, projectsApi, toast, useI18n, useSession, useTheme } from '@montra/core';
import { requireAuth } from '../../src/lib/auth';
import { buildStudioInjection, classifyStudioUrl, parseStudioMessage } from '../../src/features/projects/cabin/studioBridge';
import { printStudioHtml, shareStudioFile } from '../../src/features/projects/cabin/studioFiles';
import { OrderDesignSheet } from '../../src/features/projects/cabin/OrderDesignSheet';

const STUDIO_PATH = '/studio';
const RETURN_TO = '/project/studio';
/** A second auth-required this soon after a reload-with-session means the session is not accepted: no more reloads. */
const AUTH_RETRY_WINDOW_MS = 60_000;
/** design-saved is followed within this window by order-request when the user ordered an unsaved design. */
const SAVED_TOAST_DELAY_MS = 800;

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
  /** When the WebView last (re)loaded with a session: sign-in, token change or an auth-required retry. */
  const sessionLoadAtRef = useRef(0);
  const savedToastRef = useRef<{ designId: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const busyFileRef = useRef(false);
  /**
   * One-time studio exchange token, tagged with the mount it was fetched for
   * (`${token}|${nonce}`): a token from an earlier mount was already used, so
   * the WebView waits until the current mount's token (or its failure) is in.
   */
  const [exchangeFor, setExchangeFor] = useState<{ key: string; token: string | null; refused: boolean } | null>(null);
  const mountKey = token ? `${token}|${nonce}` : null;
  const preparing = !!mountKey && exchangeFor?.key !== mountKey;
  const exchange = !mountKey || preparing ? null : exchangeFor?.token ?? null;
  /** The API refused this account a studio session (403): reloading would not help. */
  const refused = !!mountKey && !preparing && !!exchangeFor?.refused;
  const refusedRef = useRef(refused);
  useEffect(() => {
    refusedRef.current = refused;
  }, [refused]);

  // Every (re)mount needs a fresh exchange token: each is accepted once.
  useEffect(() => {
    if (!mountKey) return;
    let off = false;
    projectsApi
      .studioToken()
      .then(
        (r) => ({ token: typeof r?.token === 'string' ? r.token : null, refused: false }),
        // 403: this account may not use the studio's account features (they are
        // for customer accounts); a reload would not change that.
        (e: unknown) => ({ token: null, refused: isApiError(e) && e.status === 403 }),
      )
      .then((value) => {
        if (!off) setExchangeFor({ key: mountKey, ...value });
      });
    return () => {
      off = true;
    };
  }, [mountKey]);

  // A new token remounts the WebView (see its key): that is a reload-with-session.
  useEffect(() => {
    if (token) sessionLoadAtRef.current = Date.now();
  }, [token]);

  useEffect(
    () => () => {
      if (savedToastRef.current) clearTimeout(savedToastRef.current.timer);
    },
    [],
  );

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
        exchangeToken: exchange,
        apiUrl: config.apiUrl,
        webOrigin,
        locale,
        platform: Platform.OS,
        appVersion: String(Constants?.expoConfig?.version ?? ''),
      }),
    [exchange, webOrigin, locale],
  );

  const leave = useCallback(() => {
    leavingRef.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/' as Href);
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
    // Signed in, but the API would not give this account a studio session.
    if (refusedRef.current) {
      toast.error(t('projects.studio.customerOnly'));
      return;
    }
    // Already signed in but the page still asked. Once, remount so the current
    // token is injected; asking again right after means the API does not accept
    // it here (reloading again would loop), so explain instead.
    // (The page only asks when saving/ordering really needs the session: a 401
    // from a storefront route outside the studio scope no longer sends it to
    // /login — frontend-client lib/api/client.ts.)
    if (Date.now() - sessionLoadAtRef.current < AUTH_RETRY_WINDOW_MS) {
      toast.error(t('projects.studio.sessionRejected'));
      return;
    }
    sessionLoadAtRef.current = Date.now();
    setNonce((n) => n + 1);
  }, [t]);

  const handleDownload = useCallback(
    async (name: string, mime: string, data: string) => {
      if (busyFileRef.current) return;
      busyFileRef.current = true;
      try {
        const result = await shareStudioFile(name, mime, data);
        if (result === 'unavailable') toast.error(t('projects.studio.shareUnavailable'));
      } catch {
        toast.error(t('projects.studio.downloadFailed'));
      } finally {
        busyFileRef.current = false;
      }
    },
    [t],
  );

  const handlePrint = useCallback(
    async (html: string) => {
      if (busyFileRef.current) return;
      busyFileRef.current = true;
      try {
        await printStudioHtml(html);
      } catch {
        toast.error(t('projects.studio.printFailed'));
      } finally {
        busyFileRef.current = false;
      }
    },
    [t],
  );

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
          // Save-then-order: the sheet replaces the pending "saved" toast.
          if (savedToastRef.current?.designId === msg.designId) {
            clearTimeout(savedToastRef.current.timer);
            savedToastRef.current = null;
          }
          if (requireAuth(RETURN_TO)) setOrderDesignId(msg.designId);
          break;
        case 'order-created':
          leavingRef.current = true;
          router.replace({ pathname: '/project/cabin-orders/[id]', params: { id: msg.orderId } });
          break;
        case 'design-saved': {
          if (savedToastRef.current) clearTimeout(savedToastRef.current.timer);
          const timer = setTimeout(() => {
            savedToastRef.current = null;
            toast.success(t('projects.studio.saved'));
          }, SAVED_TOAST_DELAY_MS);
          savedToastRef.current = { designId: msg.designId, timer };
          break;
        }
        case 'download':
          void handleDownload(msg.name, msg.mime, msg.data);
          break;
        case 'download-failed':
          toast.error(t(msg.reason === 'too-large' ? 'projects.studio.downloadTooLarge' : 'projects.studio.downloadFailed'));
          break;
        case 'print':
          void handlePrint(msg.html);
          break;
        case 'print-failed':
          toast.error(t('projects.studio.printFailed'));
          break;
        case 'auth-required':
          askSignIn();
          break;
        case 'close':
          leave();
          break;
      }
    },
    [webOrigin, askSignIn, leave, t, handleDownload, handlePrint],
  );

  const header = (
    <Stack.Screen
      options={{
        // «استوديو الكابينة» / «Cabin Studio» in the app's language; the page follows the same
        // language (it reads __MONTRA_APP__.locale), so header and studio always agree.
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

  if (preparing) {
    return (
      <Screen>
        {header}
        <Loading label={t('projects.studio.loading')} />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      {header}
      <WebView
        // A new session (sign-in/out, fresh exchange token) must re-run the injected script: remount.
        key={`${token ? 'auth' : 'guest'}-${exchange?.slice(-8) ?? ''}-${nonce}`}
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
        // The studio session is an httpOnly cookie on the API host (same site as the storefront).
        thirdPartyCookiesEnabled
        sharedCookiesEnabled={false}
        allowsBackForwardNavigationGestures
        pullToRefreshEnabled={false}
        setBuiltInZoomControls={false}
        allowsInlineMediaPlayback
        // The native header already sits under the status bar and the WebView starts below
        // it: no automatic insets on iOS (the page also drops its own safe-area padding in
        // the app), so the studio's top row sits right under the header with no gap.
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        style={{ flex: 1, backgroundColor: theme.colors.background }}
      />
      <OrderDesignSheet designId={orderDesignId} onClose={() => setOrderDesignId(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({ headerBtn: { padding: 8, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' } });
