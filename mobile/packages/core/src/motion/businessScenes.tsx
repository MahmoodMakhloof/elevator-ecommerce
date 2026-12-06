/**
 * Business-side feature scenes (trader / factory): the approved web
 * storyboards (design/showcase «مونترا للأعمال») simplified for React Native
 * Animated + Views. Same contract as the customer scenes (./clock).
 */

import { Animated, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { FloorIndicator } from '../ui/FloorIndicator';
import { Icon, type IconName } from '../ui/Icon';
import { Price } from '../ui/Price';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { keys, pop, ramp, rise, show, useSceneClock, useStep } from './clock';
import { Badge, Envelope, GrowBar, Initial, MiniCard, Stage, fadeOut, type SceneProps } from './parts';

const EGP = 'EGP';
/** An order reference as the app shows it (not copy: an example code). */
const ORDER_REF = '#M-48210';

/* ───────────── Inbox: requests land live ───────────── */

const ROW = 62;
const INBOX: Array<{ k: 'a' | 'b' | 'c' | 'd' | 'e'; km: string; icon: IconName; fresh: boolean }> = [
  { k: 'b', km: '6.8', icon: 'cog-outline', fresh: true },
  { k: 'a', km: '4.2', icon: 'hardware-chip-outline', fresh: true },
  { k: 'c', km: '3.5', icon: 'water-outline', fresh: false },
  { k: 'd', km: '5.0', icon: 'git-commit-outline', fresh: false },
  { k: 'e', km: '12', icon: 'cube-outline', fresh: false },
];

/** Live requests: new ones slide in at the top of the inbox (empty / waiting state of the business inbox). */
export function InboxLiveScene({ active = true, height = 250, style, replayable }: SceneProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(4400, { hold: 1200, active });
  const A = 1000;
  const B = 2800;
  return (
    <Stage clock={c} label={t('common.motion.inbox.a11y')} height={height} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <View style={styles.clip}>
          <Animated.View style={{ transform: [{ translateY: keys(c, [0, A, A + 400, B, B + 400], [-2 * ROW, -2 * ROW, -ROW, -ROW, 0]) }] }}>
            {INBOX.map((r, i) => (
              <Animated.View key={r.k} style={[styles.inRow, { opacity: r.fresh ? ramp(c, i === 1 ? A + 100 : B + 100, 350) : 1 }]}>
                <MiniCard style={styles.flex}>
                  <Badge icon={r.icon} size={36} bg={col.background} fg={col.ink} />
                  <View style={styles.flex}>
                    <Text variant="label" numberOfLines={1}>{t(`common.motion.inbox.parts.${r.k}`)}</Text>
                    <Text variant="tiny" tone="muted" numberOfLines={1}>
                      {`${t(`common.motion.inbox.places.${r.k}`)} · ${t('common.motion.inbox.km', { n: r.km })}`}
                    </Text>
                  </View>
                  {r.fresh ? <View style={[styles.newDot, { backgroundColor: col.signal }]} /> : null}
                </MiniCard>
              </Animated.View>
            ))}
          </Animated.View>
        </View>
        <Animated.View style={[styles.toast, { backgroundColor: col.ink, opacity: keys(c, [A - 200, A, A + 900, A + 1100, B - 200, B, B + 900, B + 1100], [0, 1, 1, 0, 0, 1, 1, 0]) }]}>
          <Icon name="notifications-outline" size={14} color={col.onInk} />
          <Text variant="tiny" style={{ color: col.onInk }}>{t('common.motion.inbox.newRequest')}</Text>
        </Animated.View>
      </View>
    </Stage>
  );
}

/* ───────────── Sealed bid ───────────── */

/** Price the lines → «اختم وقدّم» → the sealed envelope → submitted; it opens only at the deadline. */
export function SealedBidScene({ active = true, height = 262, style, replayable }: SceneProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(4800, { hold: 1800, active });
  const lines: Array<['machine' | 'controller' | 'doors', number]> = [['machine', 820000], ['controller', 310000], ['doors', 528000]];
  const SEAL = 2300;
  return (
    <Stage clock={c} label={t('common.motion.bid.a11y')} height={height} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <Animated.View style={[{ opacity: fadeOut(c, SEAL + 100, 300) }, { transform: [{ scale: ramp(c, SEAL + 100, 300, [1, 0.8]) }] }]}>
          <MiniCard style={styles.form}>
            {lines.map(([k, v], i) => (
              <View key={k} style={[styles.between, styles.line, { borderColor: col.divider }]}>
                <Text variant="caption" numberOfLines={1} style={styles.flex}>{t(`common.motion.bid.lines.${k}`)}</Text>
                <Animated.View style={{ opacity: ramp(c, 300 + i * 450, 250) }}>
                  <Price amount={v} currency={EGP} decimals={0} variant="caption" />
                </Animated.View>
              </View>
            ))}
            <View style={styles.between}>
              <Text variant="label">{t('common.motion.bid.total')}</Text>
              <Animated.View style={{ opacity: ramp(c, 1700, 250) }}>
                <Price amount={1658000} currency={EGP} decimals={0} variant="bodyStrong" />
              </Animated.View>
            </View>
          </MiniCard>
          <Animated.View style={[styles.cta, { backgroundColor: col.action, borderRadius: theme.radius.md }, { transform: [{ scale: keys(c, [SEAL - 250, SEAL - 120, SEAL], [1, 0.96, 1]) }] }]}>
            <Icon name="lock-closed" size={16} color={col.onAction} />
            <Text variant="label" style={{ color: col.onAction }}>{t('common.motion.bid.seal')}</Text>
          </Animated.View>
        </Animated.View>
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <Animated.View style={pop(c, SEAL + 400, 380, 0.5)}>
            <Envelope width={120} />
          </Animated.View>
          <Animated.View style={rise(c, SEAL + 800, 6)}>
            <Text variant="bodyStrong">{t('common.motion.bid.sealed')}</Text>
          </Animated.View>
          <Animated.View style={[styles.chip, { backgroundColor: col.successSoft }, pop(c, SEAL + 1000, 300)]}>
            <Icon name="checkmark" size={12} color={col.success} />
            <Text variant="tiny" style={{ color: col.success }}>{t('common.motion.bid.submitted')}</Text>
          </Animated.View>
          <Animated.View style={rise(c, SEAL + 1200, 4)}>
            <Text variant="caption" tone="muted" center>{t('common.motion.bid.opensAtDeadline')}</Text>
          </Animated.View>
        </View>
      </View>
    </Stage>
  );
}

/* ───────────── Quick quote ───────────── */

/** Type the price and delivery, send; the customer has it right away. */
export function QuickQuoteScene({ active = true, height = 240, style, replayable }: SceneProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(3800, { hold: 1600, active });
  const SEND = 2100;
  return (
    <Stage clock={c} label={t('common.motion.quote.a11y')} height={height} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <MiniCard style={styles.form}>
          <View style={styles.rowGap8}>
            <Badge icon="cog-outline" size={36} bg={col.background} fg={col.ink} />
            <Text variant="label" numberOfLines={1} style={styles.flex}>{t('common.motion.quote.part')}</Text>
          </View>
          {([['price', 2400, 500], ['delivery', 150, 1100]] as const).map(([k, v, at]) => (
            <View key={k} style={[styles.between, styles.line, { borderColor: col.divider }]}>
              <Text variant="caption" tone="muted">{t(`common.motion.quote.${k}`)}</Text>
              <Animated.View style={{ opacity: ramp(c, at, 250) }}>
                <Price amount={v} currency={EGP} decimals={0} variant="label" />
              </Animated.View>
            </View>
          ))}
          <View style={styles.between}>
            <Text variant="label">{t('common.motion.quote.total')}</Text>
            <Animated.View style={{ opacity: ramp(c, 1500, 250) }}>
              <Price amount={4950} currency={EGP} decimals={0} variant="bodyStrong" />
            </Animated.View>
          </View>
        </MiniCard>
        <View>
          <Animated.View style={[styles.cta, { backgroundColor: col.action, borderRadius: theme.radius.md }, { opacity: fadeOut(c, SEND) }, { transform: [{ scale: keys(c, [SEND - 250, SEND - 120, SEND], [1, 0.96, 1]) }] }]}>
            <Icon name="send" size={16} color={col.onAction} />
            <Text variant="label" style={{ color: col.onAction }}>{t('common.motion.quote.send')}</Text>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.cta, { backgroundColor: col.success, borderRadius: theme.radius.md, opacity: show(c, SEND) }]}>
            <Icon name="checkmark" size={18} color={col.onAction} />
            <Text variant="label" style={{ color: col.onAction }}>{t('common.motion.quote.sent')}</Text>
          </Animated.View>
        </View>
      </View>
    </Stage>
  );
}

/* ───────────── Orders flow ───────────── */

/** One order moves new → preparing → shipping → delivered, one tap per stage. */
export function OrdersFlowScene({ active = true, height = 190, style, replayable }: SceneProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(4000, { hold: 1600, active });
  const taps = [900, 1900, 2900];
  const step = useStep(c, [0, ...taps]);
  const floors = ['new', 'preparing', 'shipping', 'delivered'].map((k) => t(`common.motion.orders.floors.${k}`));
  const cur = Math.max(0, step);
  return (
    <Stage clock={c} label={t('common.motion.orders.a11y')} height={height} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <MiniCard style={styles.form}>
          <View style={styles.between}>
            <Text variant="label">
              {`${t('common.motion.orders.order')} `}
              <Text variant="label" tabular>{ORDER_REF}</Text>
            </Text>
            <View style={[styles.chip, { backgroundColor: cur === 3 ? col.successSoft : col.actionSoft }]}>
              <Text variant="tiny" style={{ color: cur === 3 ? col.success : col.actionText }}>{floors[cur]}</Text>
            </View>
          </View>
          <View style={styles.rowGap8}>
            <Badge icon="cog-outline" size={36} bg={col.background} fg={col.ink} />
            <Text variant="caption" style={styles.flex} numberOfLines={1}>{t('common.motion.store.part')}</Text>
            <Price amount={38500} currency={EGP} decimals={0} variant="caption" />
          </View>
          <FloorIndicator steps={floors} current={step >= 3 ? 4 : cur} />
        </MiniCard>
      </View>
    </Stage>
  );
}

/* ───────────── Factory ───────────── */

/** A cabin order with its deposit in escrow: making fills up, then shipping and delivery. */
export function FactoryScene({ active = true, height = 210, style, replayable }: SceneProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(4200, { hold: 1600, active });
  const step = useStep(c, [0, 2700, 3500]);
  const floors = ['design', 'deposit', 'making', 'shipping', 'delivery'].map((k) => t(`common.motion.cabin.floors.${k}`));
  return (
    <Stage clock={c} label={t('common.motion.factory.a11y')} height={height} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <MiniCard style={styles.form}>
          <View style={styles.rowGap8}>
            <Badge icon="cube-outline" size={40} bg={col.background} fg={col.ink} />
            <View style={styles.flex}>
              <Text variant="label" numberOfLines={1}>{t('common.motion.factory.cabin')}</Text>
              <View style={[styles.chip, { backgroundColor: col.successSoft, alignSelf: 'flex-start' }]}>
                <Text variant="tiny" style={{ color: col.success }}>{t('common.motion.factory.deposit')}</Text>
              </View>
            </View>
          </View>
          <Text variant="caption" tone="muted">{t('common.motion.factory.making')}</Text>
          <GrowBar progress={ramp(c, 300, 2200)} color={col.action} track={col.muted} />
          <FloorIndicator steps={floors} current={2 + Math.max(0, step)} />
        </MiniCard>
      </View>
    </Stage>
  );
}

/* ───────────── Team ───────────── */

/** Members with roles; what each does shows up live. */
export function TeamScene({ active = true, height = 236, style, replayable }: SceneProps) {
  const { t, isRTL } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(3400, { hold: 1600, active });
  const sx = isRTL ? -1 : 1;
  const members: Array<['a' | 'b' | 'c', 'owner' | 'sales' | 'tech']> = [['a', 'owner'], ['b', 'sales'], ['c', 'tech']];
  return (
    <Stage clock={c} label={t('common.motion.team.a11y')} height={height} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <MiniCard style={styles.form}>
          {members.map(([n, r], i) => (
            <Animated.View key={n} style={[styles.rowGap8, rise(c, i * 120, 6)]}>
              <Initial name={t(`common.motion.team.names.${n}`)} size={28} />
              <Text variant="label" style={styles.flex}>{t(`common.motion.team.names.${n}`)}</Text>
              <View style={[styles.chip, { backgroundColor: col.actionSoft }]}>
                <Text variant="tiny" style={{ color: col.actionText }}>{t(`common.motion.team.roles.${r}`)}</Text>
              </View>
            </Animated.View>
          ))}
        </MiniCard>
        {(['a', 'b'] as const).map((k, i) => (
          <Animated.View key={k} style={[{ opacity: ramp(c, 1200 + i * 800, 300) }, { transform: [{ translateX: ramp(c, 1200 + i * 800, 350, [-16 * sx, 0]) }] }]}>
            <MiniCard>
              <Initial name={t(`common.motion.team.names.${k === 'a' ? 'b' : 'c'}`)} size={24} />
              <Text variant="caption" style={styles.flex} numberOfLines={1}>{t(`common.motion.team.activity.${k}`)}</Text>
              {k === 'a' ? <Price amount={2350} currency={EGP} decimals={0} variant="caption" /> : null}
            </MiniCard>
          </Animated.View>
        ))}
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  pad: { flex: 1, padding: 12, gap: 8, justifyContent: 'center' },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowGap8: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clip: { flex: 1, overflow: 'hidden' },
  inRow: { height: ROW, paddingBottom: 8 },
  newDot: { width: 8, height: 8, borderRadius: 4 },
  toast: { position: 'absolute', top: 8, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  form: { flexDirection: 'column', alignItems: 'stretch', gap: 8, paddingVertical: 10 },
  line: { borderBottomWidth: 1, paddingBottom: 6 },
  cta: { height: 44, marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
});
