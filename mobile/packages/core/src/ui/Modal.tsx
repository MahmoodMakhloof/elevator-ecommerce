import { useCallback, useEffect, useRef, useState, type ReactNode, type MutableRefObject } from 'react';
import { Keyboard, Modal as RNModal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface SheetModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** One or two lines under the title (what the sheet is for). Wraps, never truncated. */
  subtitle?: string;
  children: ReactNode;
  /** Content scrolls inside the sheet (long lists, forms). Default true. */
  scroll?: boolean;
  /** Sticky footer (primary action), pinned under the scrolling content. */
  footer?: ReactNode;
  /** The body's ScrollView (when `scroll`), e.g. to `scrollToEnd()` when a field appears. */
  scrollRef?: MutableRefObject<ScrollView | null>;
}

/** Room between the focused field and the keyboard / sheet edge. */
const FIELD_MARGIN = 16;

/**
 * Bottom-sheet style modal on RN's Modal — no gesture/reanimated dependency,
 * which keeps the native footprint and APK size small.
 *
 * Edge-to-edge (SDK 58, Android): the Modal window must be drawn under BOTH system
 * bars (`statusBarTranslucent` + `navigationBarTranslucent`). Without the second one
 * the dialog stops above the navigation / gesture bar and the screen behind shows
 * through under the sheet (its sticky footer, dimmed). Here the backdrop covers the
 * whole screen, the sheet's own background runs to the physical bottom edge and only
 * its content is padded by the bottom safe-area inset.
 *
 * Keyboard: no KeyboardAvoidingView (with edge-to-edge Android no longer resizes the
 * window, and KAV `padding`/`height` left a gap once the keyboard closed). The sheet
 * listens to the keyboard and pads its bottom by the part of the keyboard that really
 * covers it (0 when the system did resize the window), then scrolls the focused input
 * into view, so the field and the pinned primary button stay above the keyboard.
 */
export function Modal({ visible, onClose, title, subtitle, children, scroll = true, footer, scrollRef }: SheetModalProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const c = theme.colors;

  const [rootH, setRootH] = useState(0);
  /** Root height while the keyboard is closed (the full window). */
  const fullH = useRef(0);
  const [kbHeight, setKbHeight] = useState(0);
  const scrollY = useRef(0);
  const body = useRef<ScrollView | null>(null);
  const setBody = useCallback(
    (r: ScrollView | null) => {
      body.current = r;
      if (scrollRef) scrollRef.current = r;
    },
    [scrollRef],
  );

  useEffect(() => {
    if (!visible) return undefined;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKbHeight(Math.max(0, e?.endCoordinates?.height ?? 0)));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKbHeight(0));
    return () => {
      show.remove();
      hide.remove();
      setKbHeight(0);
    };
  }, [visible]);

  const kbOpen = kbHeight > 0;
  // RN Android reports the IME height above the navigation bar (ime − nav insets); the sheet
  // runs under the nav bar, so add it back. iOS reports it from the screen's bottom edge.
  const kbFromBottom = kbOpen ? kbHeight + (Platform.OS === 'android' ? insets.bottom : 0) : 0;
  // If the system shrank the window for the keyboard, that part is already handled.
  const resizedBy = kbOpen && fullH.current > 0 ? Math.max(0, fullH.current - rootH) : 0;
  const kbOverlap = kbOpen ? Math.max(0, kbFromBottom - resizedBy) : 0;
  // The keyboard covers the gesture / nav bar, so the inset only applies while it is closed.
  const bottomPad = (kbOpen ? kbOverlap : insets.bottom) + theme.spacing.md;

  // Keep the focused field visible once the keyboard is up.
  useEffect(() => {
    if (!kbOpen || !scroll) return undefined;
    const timer = setTimeout(() => {
      const sv = body.current as unknown as {
        scrollTo?: (o: { y: number; animated?: boolean }) => void;
        getNativeScrollRef?: () => { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
        measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
      } | null;
      const state = (TextInput as unknown as { State?: { currentlyFocusedInput?: () => unknown } }).State;
      const input = state?.currentlyFocusedInput?.() as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null | undefined;
      const host = sv?.getNativeScrollRef?.() ?? sv;
      if (!sv?.scrollTo || !host?.measureInWindow || !input?.measureInWindow) return;
      host.measureInWindow((_sx, sy, _sw, sh) => {
        input.measureInWindow?.((_x, y, _w, h) => {
          const visibleBottom = sy + sh - FIELD_MARGIN;
          if (y + h > visibleBottom) sv.scrollTo?.({ y: scrollY.current + (y + h - visibleBottom), animated: true });
          else if (y < sy + FIELD_MARGIN) sv.scrollTo?.({ y: Math.max(0, scrollY.current - (sy + FIELD_MARGIN - y)), animated: true });
        });
      });
    }, 60);
    return () => clearTimeout(timer);
  }, [kbOpen, kbOverlap, scroll]);

  // Leave the status bar and a strip of backdrop above the sheet.
  const maxHeight = rootH > 0 ? Math.max(200, rootH - insets.top - theme.spacing.xl) : '92%';

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        style={styles.root}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (!kbOpen) fullH.current = h;
          setRootH(h);
        }}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.a11y.close')}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              maxHeight,
              backgroundColor: c.card,
              borderTopStartRadius: theme.radius.sheet,
              borderTopEndRadius: theme.radius.sheet,
              paddingBottom: bottomPad,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: c.borderStrong }]} />
          <View style={[styles.header, { paddingHorizontal: theme.spacing.lg }]}>
            <View style={styles.titles}>
              {title ? (
                <Text variant="heading" accessibilityRole="header">
                  {title}
                </Text>
              ) : null}
              {subtitle ? (
                <Text variant="caption" tone="muted">
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.close} accessibilityRole="button" accessibilityLabel={t('common.a11y.close')}>
              <Icon name="close" size={24} color={c.textMuted} />
            </Pressable>
          </View>
          {scroll ? (
            <ScrollView
              ref={setBody}
              style={styles.body}
              contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
              keyboardShouldPersistTaps="handled"
              onScroll={(e) => {
                scrollY.current = e.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={16}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.body, { padding: theme.spacing.lg, gap: theme.spacing.md }]}>{children}</View>
          )}
          {footer ? <View style={{ paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm }}>{footer}</View> : null}
        </View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%' },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: 10, marginBottom: 4 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 8 },
  titles: { flex: 1, gap: 2, minHeight: 44, justifyContent: 'center' },
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  // Grows to its content, shrinks (and scrolls) when the sheet hits maxHeight, so the footer stays pinned.
  body: { flexGrow: 0, flexShrink: 1 },
});
