/**
 * Customer-side feature scenes: the approved web storyboards
 * (design/showcase), simplified for React Native Animated + Views.
 * Each is one SceneClock (see ./clock): starts on focus, stops on blur,
 * loops, and shows its final key frame with «reduce motion».
 * Amber budget ≤ 2 per scene (premium rule 4). Names/prices are examples.
 */

import { useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useMarketMode } from '../hooks/useMarketMode';
import { useI18n } from '../i18n/I18nProvider';
import { FloorIndicator } from '../ui/FloorIndicator';
import { Icon } from '../ui/Icon';
import { Price } from '../ui/Price';
import { useTheme } from '../ui/theme';
import { keys, pop, ramp, rise, show, useSceneClock, useStep } from './clock';
import { SceneText, Badge, Envelope, Initial, MiniCard, Rings, Stage, fadeOut, type SceneProps } from './parts';

const EGP = 'EGP';

/* ───────────── Tenders (flagship) ───────────── */

const BIDS: Array<{ co: 'a' | 'b' | 'c' | 'd'; price: number; days: number }> = [
  { co: 'a', price: 1845000, days: 45 },
  { co: 'b', price: 1920000, days: 40 },
  { co: 'c', price: 1960000, days: 60 },
  { co: 'd', price: 2010000, days: 30 },
];

/** Publish → sealed envelopes arrive → the box opens at the deadline → the winner is stamped. */
export function TenderScene({ active = true, height = 336, style, replayable }: SceneProps) {
  const { t } = useI18n();
  // Managed market: customers never see suppliers, so the demo shows numbered offers, not companies.
  const { managed } = useMarketMode();
  const bidName = (co: string, i: number) => (managed ? t('common.motion.tender.offerN', { n: i + 1 }) : t(`common.motion.tender.cos.${co}`));
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(7600, { hold: 1800, active });
  const floor = useStep(c, [0, 700, 4300, 6300]);
  const arrive = [900, 1400, 1900, 2400];
  const sealed = useStep(c, arrive) + 1;
  const OPEN = 4300;
  const WIN = 6300;
  return (
    <Stage clock={c} label={t('common.motion.tender.a11y')} height={height} style={style} replayable={replayable}>
      <View style={[styles.pad, styles.underPill]}>
        <FloorIndicator
          steps={['publish', 'sealed', 'open', 'award'].map((k) => t(`common.motion.tender.floors.${k}`))}
          current={floor}
        />
        <View style={styles.between}>
          <View>
            <Animated.View style={{ opacity: fadeOut(c, OPEN) }}>
              <SceneText variant="caption" tone="muted">{t('common.motion.tender.opensIn')}</SceneText>
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: show(c, OPEN) }]}>
              <SceneText variant="caption" tone="muted">{t('common.motion.tender.opened')}</SceneText>
            </Animated.View>
            <View>
              <Animated.View style={{ opacity: fadeOut(c, OPEN - 300) }}>
                <SceneText variant="heading" tabular style={styles.ltr}>72:00:00</SceneText>
              </Animated.View>
            </View>
          </View>
          <View style={styles.rowGap4}>
            <Icon name="lock-closed-outline" size={16} color={col.textMuted} />
            <SceneText variant="small" tabular>{`${Math.max(0, sealed)} / 4`}</SceneText>
            <SceneText variant="small" tone="muted">{t('common.motion.tender.sealedCount')}</SceneText>
          </View>
        </View>
        <View style={styles.grid}>
          {BIDS.map((b, i) => {
            const openAt = OPEN + i * 250;
            const winner = i === 0;
            return (
              <Animated.View
                key={b.co}
                style={[
                  styles.cell,
                  { opacity: winner ? ramp(c, arrive[i], 300) : keys(c, [arrive[i], arrive[i] + 300, WIN, WIN + 300], [0, 1, 1, 0.5]) },
                  { transform: [{ translateY: keys(c, [arrive[i], arrive[i] + 300, arrive[i] + 420], [-14, 2, 0]) }] },
                ]}
              >
                {/* No elevation here: a fading elevated card renders an inner rectangle on Android. */}
                <MiniCard style={[styles.bid, styles.flat, { borderColor: col.divider }]}>
                  <View style={[styles.rowGap6, winner && styles.winnerHead]}>
                    <Initial name={managed ? String(i + 1) : bidName(b.co, i)} size={24} />
                    <SceneText variant="caption" numberOfLines={1} style={styles.flex}>{bidName(b.co, i)}</SceneText>
                  </View>
                  <View style={styles.bidBody}>
                    <Animated.View style={{ opacity: fadeOut(c, openAt + 150, 250) }}>
                      <Envelope width={46} open={ramp(c, openAt, 300)} />
                    </Animated.View>
                    <Animated.View style={[styles.bidPrice, rise(c, openAt + 200, 8, 300)]}>
                      <Price amount={b.price} currency={EGP} decimals={0} variant="label" />
                      <SceneText variant="tiny" tone="muted">{t('common.motion.tender.days', { n: String(b.days) })}</SceneText>
                    </Animated.View>
                  </View>
                </MiniCard>
                {winner ? (
                  <>
                    <Animated.View pointerEvents="none" style={[styles.glow, { borderColor: col.signal, opacity: ramp(c, WIN, 300) }]} />
                    <Animated.View style={[styles.stamp, { borderColor: col.action, backgroundColor: col.card }, pop(c, WIN + 250, 360, 1.8)]}>
                      <SceneText variant="label" style={{ color: col.actionText }}>{t(managed ? 'common.motion.tender.winnerManaged' : 'common.motion.tender.winner')}</SceneText>
                    </Animated.View>
                  </>
                ) : null}
              </Animated.View>
            );
          })}
        </View>
      </View>
    </Stage>
  );
}

/* ───────────── Open market ───────────── */

const DOTS: Array<[number, number]> = [[-92, -30], [80, -36], [-60, 34], [100, 26], [-120, 6], [36, -46], [-24, -50], [126, -8], [58, 44], [-104, 46]];

/** The request radiating to the traders of the area (the market scene's top, and the «waiting for offers» state). */
function Radiate({ c, until }: { c: ReturnType<typeof useSceneClock>; until: number }) {
  const theme = useTheme();
  const col = theme.colors;
  return (
    <View style={styles.radiate}>
      <View style={styles.radiateBox}>
        <Rings clock={c} size={40} color={col.action} to={until} period={1800} count={3} grow={5} />
        {DOTS.map(([dx, dy], i) => (
          <View key={i} style={[styles.dot, { top: 55 + dy - 5, start: 120 + dx - 5, backgroundColor: col.borderStrong }]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.dotOn, { backgroundColor: col.action }, pop(c, 200 + Math.hypot(dx, dy) * 5, 300, 0.4)]} />
          </View>
        ))}
        <View style={styles.pin}>
          <Badge icon="cog-outline" size={44} bg={col.ink} fg={col.onInk} />
        </View>
      </View>
    </View>
  );
}

const OFFERS: Array<{ k: 'a' | 'b' | 'c'; price: number; rating: string }> = [
  { k: 'b', price: 2150, rating: '4.7' },
  { k: 'a', price: 1980, rating: '4.9' },
  { k: 'c', price: 2350, rating: '4.8' },
];
const SLOT = 54;

/**
 * `offers` (default): the request spreads, offers land live, then re-sort
 * by price and «أقل سعر». `offers={false}`: the endless spreading only — the
 * open-market waiting state (a request with no offers yet).
 */
export function MarketScene({ active = true, height, style, offers = true, replayable }: SceneProps & { offers?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(offers ? 5200 : 3600, { hold: offers ? 1600 : 0, active });
  const SORT = 3900;
  // arrival order b, a, c; the sort moves a (lowest) to the top
  const to = [1, 0, 2];
  return (
    <Stage clock={c} label={t(offers ? 'common.motion.market.a11y' : 'common.motion.market.waitA11y')} height={height ?? (offers ? 300 : 150)} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <Radiate c={c} until={offers ? 2400 : 3600} />
        {offers ? (
          <View style={{ height: SLOT * 3 }}>
            {OFFERS.map((o, i) => (
              <Animated.View
                key={o.k}
                style={[
                  styles.slot,
                  { top: i * SLOT },
                  { opacity: ramp(c, 2000 + i * 450, 300) },
                  { transform: [{ translateY: keys(c, [2000 + i * 450, 2000 + i * 450 + 320, SORT, SORT + 500], [-20, 0, 0, (to[i] - i) * SLOT]) }] },
                ]}
              >
                <MiniCard style={styles.offer}>
                  <Initial name={t(`common.motion.market.traders.${o.k}`)} size={28} />
                  <View style={styles.flex}>
                    <SceneText variant="label" numberOfLines={1}>{t(`common.motion.market.traders.${o.k}`)}</SceneText>
                    <View style={styles.rowGap4}>
                      <Icon name="star" size={12} color={col.star} />
                      <SceneText variant="tiny" tone="muted" tabular>{o.rating}</SceneText>
                    </View>
                  </View>
                  {o.k === 'a' ? (
                    <Animated.View style={[styles.lowest, { backgroundColor: col.successSoft }, pop(c, SORT + 600, 300)]}>
                      <Icon name="checkmark" size={12} color={col.success} />
                      <SceneText variant="tiny" style={{ color: col.success }}>{t('common.motion.market.lowest')}</SceneText>
                    </Animated.View>
                  ) : null}
                  <Price amount={o.price} currency={EGP} decimals={0} variant="label" />
                </MiniCard>
              </Animated.View>
            ))}
          </View>
        ) : null}
      </View>
    </Stage>
  );
}

/* ───────────── Technicians ───────────── */

const PINS: Array<[number, number]> = [[-80, -30], [70, -36], [96, 22], [-40, 36], [24, -46], [-130, -40], [130, 44]];

/**
 * Urgent pulse at the building → nearby verified technicians light up →
 * visit-fee offers → the nearest is on the way. `offers={false}`: the pulse
 * and the lighting only (the «اطلب فني» waiting state).
 */
export function TechsScene({ active = true, height, style, offers = true, replayable }: SceneProps & { offers?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(offers ? 5200 : 3000, { hold: offers ? 1600 : 0, active });
  const R = 110;
  const list: Array<{ k: 'a' | 'b'; fee: number; eta: number; rating: string }> = [
    { k: 'a', fee: 250, eta: 20, rating: '4.9' },
    { k: 'b', fee: 300, eta: 35, rating: '4.8' },
  ];
  return (
    <Stage clock={c} label={t(offers ? 'common.motion.techs.a11y' : 'common.motion.techs.waitA11y')} height={height ?? (offers ? 300 : 150)} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <View style={styles.radiate}>
          <View style={styles.radiateBox}>
            <Animated.View style={[styles.radius, { width: R * 2, height: R, borderRadius: R, borderColor: col.action, backgroundColor: col.actionSoft }, pop(c, 300, 500, 0.3)]} />
            <Rings clock={c} size={44} color={col.signal} to={offers ? 2400 : 3000} period={1300} count={2} grow={2.6} />
            {PINS.map(([dx, dy], i) => {
              const near = Math.hypot(dx, dy * 2) < R;
              return (
                <View key={i} style={[styles.tpin, { top: 55 + dy - 11, start: 120 + dx - 11, backgroundColor: col.borderStrong }]}>
                  <Icon name="construct" size={12} color={col.onAction} />
                  {near ? (
                    <Animated.View style={[StyleSheet.absoluteFill, styles.tpinOn, { backgroundColor: col.action }, pop(c, 700 + Math.hypot(dx, dy) * 5, 360, 0.5)]}>
                      <Icon name="construct" size={12} color={col.onAction} />
                    </Animated.View>
                  ) : null}
                </View>
              );
            })}
            <View style={styles.pin}>
              <View style={[styles.building, { backgroundColor: col.ink }]}>
                <Icon name="business" size={20} color={col.onInk} />
              </View>
            </View>
          </View>
          <View style={[styles.urgent, { backgroundColor: col.signal }]}>
            <Icon name="flash" size={12} color={col.onSignal} />
            <SceneText variant="tiny" style={{ color: col.onSignal, fontWeight: '600' }}>{t('common.motion.techs.urgent')}</SceneText>
          </View>
        </View>
        {offers ? (
          <View style={styles.gap6}>
            {list.map((o, i) => (
              <Animated.View key={o.k} style={rise(c, 2300 + i * 300, 10)}>
                <MiniCard style={styles.offer}>
                  {i === 0 ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: col.actionSoft, borderRadius: theme.radius.md, opacity: ramp(c, 3500, 250) }]} /> : null}
                  <Initial name={t(`common.motion.techs.names.${o.k}`)} size={28} />
                  <View style={styles.flex}>
                    <SceneText variant="label" numberOfLines={1}>{t(`common.motion.techs.names.${o.k}`)}</SceneText>
                    <View style={styles.rowGap4}>
                      <Icon name="star" size={12} color={col.star} />
                      <SceneText variant="tiny" tone="muted" tabular>{o.rating}</SceneText>
                      <SceneText variant="tiny" tone="muted">{`· ${t('common.motion.techs.eta', { n: String(o.eta) })}`}</SceneText>
                    </View>
                  </View>
                  <View style={styles.end}>
                    <SceneText variant="tiny" tone="muted">{t('common.motion.techs.fee')}</SceneText>
                    <Price amount={o.fee} currency={EGP} decimals={0} variant="label" />
                  </View>
                </MiniCard>
              </Animated.View>
            ))}
            <Animated.View style={[styles.status, { backgroundColor: col.actionSoft }, rise(c, 4000, 6)]}>
              <Icon name="navigate-outline" size={14} color={col.actionText} />
              <SceneText variant="small" style={{ color: col.actionText }}>{`${t('common.motion.techs.onWay')} · ${t('common.motion.techs.eta', { n: '20' })}`}</SceneText>
            </Animated.View>
          </View>
        ) : null}
      </View>
    </Stage>
  );
}

/* ───────────── Cabin Studio ───────────── */

const WALLS = ['#D3DAE4', '#94603F', '#22406F'];

/** A finish changes the cabin and the price at once → order → floors to delivery. */
export function CabinScene({ active = true, height = 268, style, replayable }: SceneProps) {
  const { t, isRTL } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(6200, { hold: 1600, active });
  const floor = useStep(c, [3000, 3600, 4200, 4800, 5400]);
  const SW = 1000;
  const LIGHT = 2000;
  const sx = isRTL ? -1 : 1;
  return (
    <Stage clock={c} label={t('common.motion.cabin.a11y')} height={height} style={style} replayable={replayable}>
      <View style={[styles.pad, styles.underPill]}>
        <View style={styles.cabinRow}>
          {/* illustration colours (premium rule 4: not counted in the colour budget) */}
          <View style={[styles.cabin, { borderColor: col.ink }]}>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: WALLS[0] }]} />
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: WALLS[1], opacity: ramp(c, SW, 450) }]} />
            {[0.33, 0.66].map((x) => (
              <View key={x} style={[styles.panelLine, { start: `${x * 100}%` }]} />
            ))}
            <View style={[styles.light, { backgroundColor: '#EAF4FF' }]} />
            <Animated.View style={[styles.light, { backgroundColor: '#FFD49A', opacity: ramp(c, LIGHT, 450) }]} />
            <Animated.View style={[styles.glowLight, { opacity: ramp(c, LIGHT, 450) }]} />
            <View style={[styles.floorStrip, { backgroundColor: '#5B6678' }]} />
          </View>
          <View style={styles.cabinOpts}>
            <View style={styles.between}>
              <SceneText variant="caption" tone="muted">{t('common.motion.cabin.walls')}</SceneText>
              <View>
                <Animated.View style={{ opacity: fadeOut(c, SW) }}>
                  <SceneText variant="label">{t('common.motion.cabin.finish.steel')}</SceneText>
                </Animated.View>
                <Animated.View style={[StyleSheet.absoluteFill, { opacity: show(c, SW) }]}>
                  <SceneText variant="label">{t('common.motion.cabin.finish.walnut')}</SceneText>
                </Animated.View>
              </View>
            </View>
            <View style={styles.swatches}>
              {WALLS.map((w) => (
                <View key={w} style={[styles.swatch, { backgroundColor: w }]} />
              ))}
              <Animated.View style={[styles.swRing, { borderColor: col.action }, { transform: [{ translateX: ramp(c, SW - 300, 300, [0, sx * 40]) }] }]} />
            </View>
            <SceneText variant="caption" tone="muted">{t('common.motion.cabin.estimate')}</SceneText>
            <View>
              {[186400, 204900, 212100].map((p, i) => (
                <Animated.View
                  key={p}
                  style={[i ? StyleSheet.absoluteFill : null, { opacity: i === 0 ? fadeOut(c, SW) : i === 1 ? keys(c, [SW, SW + 200, LIGHT, LIGHT + 200], [0, 1, 1, 0]) : show(c, LIGHT) }]}
                >
                  <Price amount={p} currency={EGP} decimals={0} variant="heading" />
                </Animated.View>
              ))}
            </View>
          </View>
        </View>
        <Animated.View style={rise(c, 2900, 8)}>
          <FloorIndicator steps={['design', 'deposit', 'making', 'shipping', 'delivery'].map((k) => t(`common.motion.cabin.floors.${k}`))} current={floor} />
        </Animated.View>
      </View>
    </Stage>
  );
}

/* ───────────── Store order ───────────── */

/** Add to cart → the order's floors to delivery, the truck moving along. */
export function StoreScene({ active = true, height = 232, style, replayable }: SceneProps) {
  const { t, isRTL } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(4800, { hold: 1600, active });
  const floor = useStep(c, [1600, 2300, 3000, 3700]);
  const [w, setW] = useState(280);
  return (
    <Stage clock={c} label={t('common.motion.store.a11y')} height={height} style={style} replayable={replayable}>
      <View style={styles.pad}>
        <MiniCard style={styles.product}>
          <Badge icon="cog-outline" size={48} bg={col.background} fg={col.ink} />
          <View style={styles.flex}>
            <SceneText variant="label" numberOfLines={1}>{t('common.motion.store.part')}</SceneText>
            <SceneText variant="tiny" tone="muted" numberOfLines={1}>{t('common.motion.store.inStock')}</SceneText>
            <Price amount={38500} currency={EGP} decimals={0} variant="label" />
          </View>
          <View>
            <Icon name="cart-outline" size={24} color={col.ink} />
            <Animated.View style={[styles.cartBadge, { backgroundColor: col.action }, pop(c, 1100, 300, 0.3)]}>
              <SceneText variant="tiny" style={{ color: col.onAction, fontWeight: '700' }}>1</SceneText>
            </Animated.View>
          </View>
        </MiniCard>
        <Animated.View style={[styles.cta, { backgroundColor: col.action, borderRadius: theme.radius.md }, { opacity: fadeOut(c, 1500) }, { transform: [{ scale: keys(c, [700, 820, 960], [1, 0.96, 1]) }] }]}>
          <Icon name="add" size={18} color={col.onAction} />
          <SceneText variant="label" style={{ color: col.onAction }}>{t('common.motion.store.add')}</SceneText>
        </Animated.View>
        <Animated.View style={[styles.gap8, { marginTop: -52 }, rise(c, 1500, 10)]}>
          <FloorIndicator steps={['order', 'preparing', 'shipping', 'delivered'].map((k) => t(`common.motion.store.floors.${k}`))} current={floor} />
          <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[styles.track, { backgroundColor: col.muted }]}>
            <Animated.View style={{ transform: [{ translateX: ramp(c, 1600, 2100, [0, (isRTL ? -1 : 1) * Math.max(0, w - 32)]) }] }}>
              <Icon name="car-outline" size={22} color={col.action} />
            </Animated.View>
          </View>
        </Animated.View>
      </View>
    </Stage>
  );
}

/* ───────────── Used market ───────────── */

/** A part leaves the seller, sits in the market with condition and price, then reaches a buyer who makes contact. */
export function UsedScene({ active = true, height = 200, style, replayable }: SceneProps) {
  const { t, isRTL } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(3800, { hold: 1400, active });
  const sx = isRTL ? -1 : 1;
  return (
    <Stage clock={c} label={t('common.motion.used.a11y')} height={height} style={style} replayable={replayable}>
      <View style={[styles.pad, styles.usedRow]}>
        <Animated.View style={[styles.person, rise(c, 0)]}>
          <Badge icon="person-outline" size={40} bg={col.actionSoft} fg={col.actionText} />
          <SceneText variant="caption">{t('common.motion.used.seller')}</SceneText>
        </Animated.View>
        <Animated.View style={[styles.flex, { opacity: ramp(c, 500, 300) }, { transform: [{ translateX: ramp(c, 500, 600, [-50 * sx, 0]) }] }]}>
          <MiniCard style={styles.usedCard}>
            <Badge icon="hardware-chip-outline" size={48} bg={col.background} fg={col.ink} />
            <SceneText variant="label" numberOfLines={2} style={styles.center}>{t('common.motion.used.part')}</SceneText>
            <Animated.View style={[styles.chip, { backgroundColor: col.ink }, pop(c, 1200, 260)]}>
              <SceneText variant="tiny" style={{ color: col.onInk }}>{t('common.motion.used.condition')}</SceneText>
            </Animated.View>
            <Animated.View style={rise(c, 1400, 6)}>
              <Price amount={3200} currency={EGP} decimals={0} variant="label" />
            </Animated.View>
          </MiniCard>
          <Animated.View style={[styles.flyer, { opacity: keys(c, [2100, 2200, 2700, 2800], [0, 1, 1, 0]) }, { transform: [{ translateX: ramp(c, 2100, 700, [0, 90 * sx]) }, { scale: ramp(c, 2100, 700, [1, 0.5]) }] }]}>
            <Badge icon="hardware-chip-outline" size={28} bg={col.card} fg={col.ink} />
          </Animated.View>
        </Animated.View>
        <Animated.View style={[styles.person, rise(c, 100)]}>
          <Badge icon="person-outline" size={40} bg={col.actionSoft} fg={col.actionText} />
          <SceneText variant="caption">{t('common.motion.used.buyer')}</SceneText>
          <Animated.View style={[styles.contact, { backgroundColor: col.successSoft }, pop(c, 2800, 300)]}>
            <Icon name="chatbubble-outline" size={12} color={col.success} />
            <SceneText variant="tiny" style={{ color: col.success }}>{t('common.motion.used.contact')}</SceneText>
          </Animated.View>
        </Animated.View>
      </View>
    </Stage>
  );
}

/* ───────────── Assistant ───────────── */

/** One sentence → the assistant prepares the order → nothing happens until the user confirms. */
export function AssistantScene({ active = true, height = 268, style, replayable }: SceneProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const col = theme.colors;
  const c = useSceneClock(4800, { hold: 1800, active });
  const lines: Array<['a' | 'b' | 'c', number]> = [['a', 4800], ['b', 1920], ['c', 650]];
  const SEND = 3900;
  return (
    <Stage clock={c} label={t('common.motion.assistant.a11y')} height={height} style={style} replayable={replayable}>
      <View style={[styles.pad, styles.gap6]}>
        <Animated.View style={[styles.bubble, styles.me, { backgroundColor: col.action }, rise(c, 200, 6)]}>
          <SceneText variant="small" style={{ color: col.onAction }}>{t('common.motion.assistant.ask')}</SceneText>
        </Animated.View>
        <View>
          <Animated.View style={[styles.bubble, styles.typing, { backgroundColor: col.card, opacity: keys(c, [800, 950, 1450, 1550], [0, 1, 1, 0]) }]}>
            {[0, 1, 2].map((i) => (
              <Animated.View key={i} style={[styles.typingDot, { backgroundColor: col.textFaint, opacity: keys(c, [800 + i * 120, 950 + i * 120, 1100 + i * 120, 1250 + i * 120], [0.4, 1, 0.4, 1]) }]} />
            ))}
          </Animated.View>
          <Animated.View style={[styles.bubble, styles.ai, { backgroundColor: col.card }, rise(c, 1550, 6)]}>
            <SceneText variant="small">{t('common.motion.assistant.answer')}</SceneText>
          </Animated.View>
        </View>
        <Animated.View style={rise(c, 2000, 10)}>
          <MiniCard style={styles.order}>
            {lines.map(([k, p], i) => (
              <Animated.View key={k} style={[styles.between, { opacity: ramp(c, 2200 + i * 150, 250) }]}>
                <SceneText variant="caption" numberOfLines={1} style={styles.flex}>{t(`common.motion.assistant.lines.${k}`)}</SceneText>
                <Price amount={p} currency={EGP} decimals={0} variant="caption" />
              </Animated.View>
            ))}
            <View style={[styles.between, styles.totalRow, { borderColor: col.divider }]}>
              <SceneText variant="label">{t('common.motion.assistant.total')}</SceneText>
              <Animated.View style={{ opacity: ramp(c, 2700, 250) }}>
                <Price amount={7370} currency={EGP} decimals={0} variant="label" />
              </Animated.View>
            </View>
            <View>
              <Animated.View style={[styles.cta, { backgroundColor: col.action, borderRadius: theme.radius.md }, { opacity: fadeOut(c, SEND) }, { transform: [{ scale: keys(c, [SEND - 250, SEND - 120, SEND], [1, 0.96, 1]) }] }]}>
                <SceneText variant="label" style={{ color: col.onAction }}>{t('common.motion.assistant.confirm')}</SceneText>
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, styles.cta, { backgroundColor: col.success, borderRadius: theme.radius.md, opacity: show(c, SEND) }]}>
                <Icon name="checkmark" size={18} color={col.onAction} />
                <SceneText variant="label" style={{ color: col.onAction }}>{t('common.motion.assistant.sent')}</SceneText>
              </Animated.View>
            </View>
          </MiniCard>
        </Animated.View>
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  pad: { flex: 1, padding: 12, gap: 8, justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  ltr: { writingDirection: 'ltr' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowGap4: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gap6: { gap: 6 },
  gap8: { gap: 8 },
  end: { alignItems: 'flex-end' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48.5%' },
  /** The «مثال توضيحي» pill (Stage, top start, ends at 32) stays clear of what starts under it. */
  underPill: { paddingTop: 40 },
  flat: { elevation: 0, shadowOpacity: 0, shadowRadius: 0, borderWidth: 1 },
  winnerHead: { paddingEnd: 56 },
  bid: { flexDirection: 'column', alignItems: 'stretch', gap: 6, paddingVertical: 8, paddingHorizontal: 8 },
  bidBody: { height: 36, alignItems: 'center', justifyContent: 'center' },
  bidPrice: { position: 'absolute', alignItems: 'center' },
  glow: { position: 'absolute', top: -2, bottom: -2, start: -2, end: -2, borderWidth: 2, borderRadius: 14 },
  stamp: { position: 'absolute', top: -9, end: 6, borderWidth: 2, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 1, transform: [{ rotate: '-8deg' }] },
  radiate: { height: 110, alignItems: 'center', justifyContent: 'center' },
  radiateBox: { width: 240, height: 110 },
  pin: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5 },
  dotOn: { borderRadius: 5 },
  slot: { position: 'absolute', start: 0, end: 0 },
  offer: { minHeight: 40 },
  lowest: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  radius: { position: 'absolute', top: 0, start: 10, borderWidth: 1.5, borderStyle: 'dashed', opacity: 0.6 },
  tpin: { position: 'absolute', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tpinOn: { borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  building: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  urgent: { position: 'absolute', bottom: 0, start: 0, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  cabinRow: { flexDirection: 'row', gap: 12, flex: 1 },
  cabin: { width: 112, borderWidth: 3, borderRadius: 8, overflow: 'hidden' },
  panelLine: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(11,27,58,0.18)' },
  light: { position: 'absolute', top: 0, start: 0, end: 0, height: 6 },
  glowLight: { position: 'absolute', top: 6, start: 0, end: 0, height: 40, backgroundColor: 'rgba(255,212,154,0.25)' },
  floorStrip: { position: 'absolute', bottom: 0, start: 0, end: 0, height: 22 },
  cabinOpts: { flex: 1, gap: 8, justifyContent: 'center' },
  swatches: { flexDirection: 'row', gap: 12, paddingVertical: 4 },
  swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(11,27,58,0.12)' },
  swRing: { position: 'absolute', top: 0, start: -4, width: 36, height: 36, borderRadius: 18, borderWidth: 2 },
  product: { paddingVertical: 10 },
  cartBadge: { position: 'absolute', top: -6, end: -8, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  cta: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  track: { height: 28, borderRadius: 14, justifyContent: 'center', paddingHorizontal: 4 },
  usedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  person: { width: 64, alignItems: 'center', gap: 4 },
  usedCard: { flexDirection: 'column', gap: 4, paddingVertical: 10 },
  chip: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  flyer: { position: 'absolute', top: '40%', end: -14 },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  bubble: { maxWidth: '82%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  me: { alignSelf: 'flex-end' },
  ai: { alignSelf: 'flex-start' },
  typing: { position: 'absolute', top: 0, start: 0, flexDirection: 'row', gap: 4, paddingVertical: 12 },
  typingDot: { width: 6, height: 6, borderRadius: 3 },
  order: { flexDirection: 'column', alignItems: 'stretch', gap: 4, paddingVertical: 10 },
  totalRow: { borderTopWidth: 1, paddingTop: 6 },
});
