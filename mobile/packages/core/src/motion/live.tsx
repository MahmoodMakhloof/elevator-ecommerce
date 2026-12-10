/**
 * Motion on REAL screens (v7, owner request): small components that sit over
 * the existing data and logic and only animate it. Never fake a value: every
 * number shown comes from the caller's API data. «Reduce motion» = the final
 * state at once. React Native Animated, transform/opacity, native driver.
 *
 *  - SealedBox: the tender before its deadline (the API hides every price):
 *    one sealed envelope per real bid, with the bidder's name, verified badge
 *    and submission time when the API sends `sealedBids` (owner decision
 *    2026-12-07), + a live countdown to the opening.
 *  - Reveal: a revealed bid / new offer arriving (the envelope opens, the
 *    card rises), in order (`index`), once per `id` per app run.
 *  - WinnerStamp, LowestBadge: the stamp that lands, the badge that pops.
 *  - SealedBid: the bidder's submitted bid (seals with motion right after
 *    submit) + countdown; OutcomeBanner: won / not awarded.
 *  - Arrive: a list row that slides in when polling brings it (new offer,
 *    new inbox request), skipping rows present at first paint.
 *  - Radiating: the waiting state's rings, with the real reach count if the
 *    API gives one.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as RN from 'react-native';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { standardEasing, useReducedMotion } from '../ui/motion';
import { elevation, useTheme } from '../ui/theme';
import { Envelope } from './parts';
import type { TenderSealedEnvelope } from '../api/tenders';

const SPRING = Easing.bezier(0.34, 1.56, 0.64, 1);

/** Seconds left to `iso`, ticking each second. */
export function useCountdown(iso: string): { days: number; text: string; done: boolean } {
  const target = new Date(iso).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(s / 86400);
  const r = s % 86400;
  return { days, done: s === 0, text: [Math.floor(r / 3600), Math.floor((r % 3600) / 60), r % 60].map((v) => String(v).padStart(2, '0')).join(':') };
}

/** One animated value 0 → 1 after `delay` ms, on mount (or instantly with reduce motion). */
function useEnter(delay = 0, duration = 420, easing = standardEasing, enabled = true) {
  const reduced = useReducedMotion();
  const skip = reduced || !enabled;
  const v = useRef(new Animated.Value(skip ? 1 : 0)).current;
  useEffect(() => {
    if (skip) {
      v.setValue(1);
      return;
    }
    const a = Animated.timing(v, { toValue: 1, duration, delay, easing, useNativeDriver: true });
    a.start();
    return () => a.stop();
    // entry only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skip]);
  return v;
}

function Drop({ index, children }: { index: number; children: ReactNode }) {
  const v = useEnter(Math.min(index, 6) * 90, 480, SPRING);
  return (
    <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** Before the deadline: a sealed envelope per real bid and the live countdown to the opening. */
export function SealedBox({
  deadline,
  count,
  envelopes,
  formatTime,
  style,
}: {
  deadline: string;
  count: number;
  /** Owner view: who submitted and when (API `sealedBids`); without it, anonymous envelopes per `count`. */
  envelopes?: TenderSealedEnvelope[] | null;
  formatTime?: (iso: string) => string;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const cd = useCountdown(deadline);
  const shown = Math.min(count, 8);
  const named = envelopes && envelopes.length > 0 ? envelopes : null;
  const time = (iso: string) => (formatTime ? formatTime(iso) : iso);
  return (
    <View style={[styles.box, { backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1), style]}>
      <View style={styles.between}>
        <View>
          <Text variant="caption" tone="muted">{t('common.motion.live.opensIn')}</Text>
          <View style={styles.row}>
            {cd.days > 0 ? <Text variant="label">{t('common.motion.live.days', { n: String(cd.days) })}</Text> : null}
            <Text variant="heading" tabular style={styles.ltr} accessibilityLiveRegion="none">{cd.text}</Text>
          </View>
        </View>
        <View style={styles.row}>
          <Icon name="lock-closed-outline" size={16} color={theme.colors.textMuted} />
          <Text variant="label" tabular>{String(count)}</Text>
          <Text variant="caption" tone="muted">{t('common.motion.live.sealedBids')}</Text>
        </View>
      </View>
      {named ? (
        <View style={styles.named}>
          {named.map((e, i) => (
            <Drop key={`${e.submittedAt}-${i}`} index={i}>
              <View
                style={[styles.namedRow, { borderColor: theme.colors.border, borderRadius: theme.radius.md }]}
                accessible
                accessibilityLabel={t('common.motion.live.envelopeA11y', { name: e.companyName, time: time(e.submittedAt) })}
              >
                <Envelope width={56} />
                <View style={styles.namedText}>
                  <View style={styles.row}>
                    <Text variant="label" numberOfLines={2} style={styles.shrink}>{e.companyName}</Text>
                    {e.verified ? (
                      <View style={[styles.pill, { backgroundColor: theme.colors.successSoft }]}>
                        <Icon name="checkmark-circle" size={12} color={theme.colors.success} />
                        <Text variant="tiny" style={{ color: theme.colors.success }}>{t('common.motion.live.verified')}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text variant="caption" tone="muted">{t('common.motion.live.submittedAt', { time: time(e.submittedAt) })}</Text>
                </View>
              </View>
            </Drop>
          ))}
        </View>
      ) : shown > 0 ? (
        <View style={styles.envs} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {Array.from({ length: shown }, (_, i) => (
            <Drop key={i} index={i}>
              <Envelope width={64} />
            </Drop>
          ))}
        </View>
      ) : (
        <Text variant="caption" tone="muted">{t('common.motion.live.noBids')}</Text>
      )}
      <Text variant="tiny" tone="muted">{t('common.motion.live.nobodySees')}</Text>
    </View>
  );
}

const revealed = new Set<string>();

/**
 * A revealed bid: the envelope opens, then the card rises — in order
 * (`index`), the first time `id` is shown in this app run.
 */
export function Reveal({ id, index, children }: { id: string; index: number; children: ReactNode }) {
  const [first] = useState(() => !revealed.has(id));
  useEffect(() => {
    revealed.add(id);
  }, [id]);
  const v = useEnter(400 + Math.min(index, 8) * 380, 700, Easing.linear, first);
  const env = v.interpolate({ inputRange: [0, 0.35, 0.55], outputRange: [1, 1, 0], extrapolate: 'clamp' });
  const card = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' });
  return (
    <View>
      <Animated.View style={{ opacity: card, transform: [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>{children}</Animated.View>
      {first ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { opacity: env, transform: [{ scale: v.interpolate({ inputRange: [0, 0.35, 0.55], outputRange: [1, 1.04, 0.9], extrapolate: 'clamp' }) }] }]}>
          <Envelope width={120} open={v.interpolate({ inputRange: [0, 0.2, 0.4], outputRange: [0, 0, 1], extrapolate: 'clamp' })} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** «الفائز»: lands with a small bounce when `animate` (right after the award), static otherwise. */
export function WinnerStamp({ animate = false }: { animate?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const v = useEnter(150, 380, SPRING, animate);
  return (
    <Animated.View
      style={[
        styles.stamp,
        { borderColor: theme.colors.action, backgroundColor: theme.colors.card },
        { opacity: v, transform: [{ rotate: '-8deg' }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) }] },
      ]}
    >
      <Text variant="label" style={{ color: theme.colors.actionText }}>{t('common.motion.live.winner')}</Text>
    </Animated.View>
  );
}

/** «أقل سعر» — pops in (again) whenever `keyId` (the cheapest row) changes. */
export function LowestBadge({ keyId }: { keyId?: string }) {
  return <LowestBadgeInner key={keyId ?? 'x'} />;
}
function LowestBadgeInner() {
  const { t } = useI18n();
  const theme = useTheme();
  const v = useEnter(250, 320, SPRING);
  return (
    <Animated.View style={[styles.pill, { backgroundColor: theme.colors.successSoft }, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
      <Icon name="checkmark" size={12} color={theme.colors.success} />
      <Text variant="tiny" style={{ color: theme.colors.success, fontWeight: '600' }}>{t('common.motion.live.lowest')}</Text>
    </Animated.View>
  );
}

/** The bidder's submitted bid, sealed: envelope + submitted time + countdown. Seals with motion when `justSealed`. */
export function SealedBid({ submittedAt, deadline, justSealed, formatTime }: { submittedAt: string; deadline: string; justSealed: boolean; formatTime: (iso: string) => string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const cd = useCountdown(deadline);
  const v = useEnter(0, 1100, Easing.linear, justSealed);
  const env = v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const text = v.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' });
  return (
    <View style={[styles.box, styles.centerBox, { backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <Animated.View style={{ opacity: env, transform: [{ scale: env.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }, { translateY: env.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>
        <Envelope width={140} open={v.interpolate({ inputRange: [0, 0.4, 0.7], outputRange: [1, 1, 0], extrapolate: 'clamp' })} />
      </Animated.View>
      <Animated.View style={[styles.centerBox, { opacity: text }]}>
        <Text variant="bodyStrong">{t('common.motion.live.sealedTitle')}</Text>
        <View style={[styles.pill, { backgroundColor: theme.colors.successSoft }]}>
          <Icon name="checkmark" size={12} color={theme.colors.success} />
          <Text variant="tiny" style={{ color: theme.colors.success }}>{t('common.motion.live.submittedAt', { time: formatTime(submittedAt) })}</Text>
        </View>
        <View style={styles.row}>
          <Text variant="caption" tone="muted">{t('common.motion.live.opensWithOthers')}</Text>
          {cd.days > 0 ? <Text variant="caption">{t('common.motion.live.days', { n: String(cd.days) })}</Text> : null}
          <Text variant="label" tabular style={styles.ltr}>{cd.text}</Text>
        </View>
        <Text variant="tiny" tone="muted" style={styles.centerText}>{t('common.motion.live.ownerSeesName')}</Text>
      </Animated.View>
    </View>
  );
}

/** Won: the trophy and the stamp land; not awarded: a calm line. */
export function OutcomeBanner({ outcome }: { outcome: 'WON' | 'LOST' }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const v = useEnter(0, 380);
  return (
    <Animated.View style={[styles.box, styles.row, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1), { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {outcome === 'WON' ? (
        <>
          <View style={[styles.trophy, { backgroundColor: c.signal }]}>
            <Icon name="trophy" size={24} color={c.onSignal} />
          </View>
          <Text variant="subheading" style={styles.flex}>{t('common.motion.live.won')}</Text>
          <WinnerStamp animate />
        </>
      ) : (
        <Text variant="small" tone="muted" style={styles.flex}>{t('common.motion.live.lost')}</Text>
      )}
    </Animated.View>
  );
}

/**
 * Which rows are new since the list first loaded (polling brought them).
 * The rows present when `ready` first becomes true are known; any id seen
 * later is new once. Pure bookkeeping in a ref: no extra renders.
 */
export function useArrivals(ids: string[], ready: boolean): (id: string) => boolean {
  const known = useRef<Set<string> | null>(null);
  const fresh = useRef<Set<string>>(new Set());
  if (ready && !known.current) known.current = new Set(ids);
  if (known.current) {
    for (const id of ids) {
      if (!known.current.has(id)) {
        known.current.add(id);
        fresh.current.add(id);
      }
    }
  }
  return (id: string) => fresh.current.has(id);
}

/**
 * Slides a row in from above (when `animate`, decided at mount); static otherwise.
 * `pill` (real arrivals only): a «طلب جديد»-style chip tied to THIS item that
 * fades after a few seconds, plus a brief highlight. Never shown on first load.
 */
export function Arrive({ animate, children, style, pill }: { animate: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; pill?: string }) {
  const [play] = useState(animate);
  const theme = useTheme();
  const reduced = useReducedMotion();
  const v = useEnter(0, 460, SPRING, play);
  const [pillOn, setPillOn] = useState(play && !!pill);
  const glow = useRef(new Animated.Value(play ? 1 : 0)).current;
  useEffect(() => {
    if (!play) return;
    const a = Animated.timing(glow, { toValue: 0, duration: reduced ? 1 : 2600, delay: 700, useNativeDriver: true });
    a.start();
    const id = setTimeout(() => setPillOn(false), 4500);
    return () => {
      a.stop();
      clearTimeout(id);
    };
    // entry only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);
  return (
    <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }] }]}>
      {children}
      {play ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.actionSoft, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }) }]} /> : null}
      {pillOn && pill ? (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.arrivePill, { backgroundColor: theme.colors.ink }]}>
          <Icon name="notifications-outline" size={12} color={theme.colors.onInk} />
          <Text variant="tiny" style={{ color: theme.colors.onInk }}>{pill}</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** «تم الإرسال»: a success bar that pops in where the primary button was (after a real send succeeded). */
export function SuccessPop({ label }: { label?: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const v = useEnter(0, 360, SPRING);
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[styles.success, { backgroundColor: theme.colors.success, borderRadius: theme.radius.md }, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}
    >
      <Icon name="checkmark-circle" size={20} color={theme.colors.onAction} />
      <Text variant="bodyStrong" style={{ color: theme.colors.onAction }}>{label ?? t('common.motion.live.sent')}</Text>
    </Animated.View>
  );
}

/** Animate the next re-order of a list (offers re-ranked when a cheaper one lands). */
export function animateNextLayout(reduced: boolean) {
  // React Native's LayoutAnimation (typed loosely: the lite typecheck shim does not declare it).
  const LA = (RN as unknown as { LayoutAnimation?: { configureNext: (c: unknown) => void; create: (d: number, t: unknown, p: unknown) => unknown; Types: Record<string, unknown>; Properties: Record<string, unknown> } }).LayoutAnimation;
  if (reduced || !LA) return;
  LA.configureNext(LA.create(320, LA.Types.easeInEaseOut, LA.Properties.opacity));
}

const styles = StyleSheet.create({
  arrivePill: { position: 'absolute', top: 6, start: 10, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  box: { padding: 16, gap: 12 },
  centerBox: { alignItems: 'center', gap: 8 },
  centerText: { textAlign: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  flex: { flex: 1 },
  ltr: { writingDirection: 'ltr' },
  envs: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  named: { gap: 8 },
  namedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, padding: 10, minHeight: 56 },
  namedText: { flex: 1, gap: 2 },
  shrink: { flexShrink: 1 },
  stamp: { borderWidth: 2.5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  success: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  trophy: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
