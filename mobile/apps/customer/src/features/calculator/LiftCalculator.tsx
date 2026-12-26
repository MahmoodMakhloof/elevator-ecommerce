/**
 * The lift price calculator (web /elevator-price-calculator): the building is drawn and changed by hand, and every price
 * is worked out on the phone from the owner's published list while it is being touched. What the list does not price is
 * said to need a quotation, never guessed.
 */
import { useRef, useState } from 'react';
import { Pressable, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Icon, Screen, SegmentedTabs, Text, config, joinList, liftPrices, useCountUp, useI18n, useTheme } from '@montra/core';
import { technicianRequestHref } from '../services/technicianRequest';
import { CABIN_SIZE, CabinPlan, DoorPicture, InkSegments, InkStepper, MachinePicture, Moved, Option, Part } from './controls';
import { LiftDrawing } from './LiftDrawing';

const { LIFT_BUILDINGS, LIFT_CAPACITIES, LIFT_MAINTENANCE_BANDS, LIFT_PERSONS, LIFT_TIERS, cabinsFor, liftEstimate, maintenanceEstimate, priceChange, stopsOf, wishedLift } = liftPrices;
type Tier = liftPrices.LiftTier;
type Wish = liftPrices.LiftWish;
export type Mode = 'installation' | 'maintenance';

const DOORS = ['SEMI_AUTOMATIC', 'AUTOMATIC'] as const;
const MACHINES = ['GEARED', 'GEARLESS'] as const;
const next = <T,>(among: readonly T[], now: T): T => among[(among.indexOf(now) + 1) % among.length];
const num = (n: number) => Math.round(n).toLocaleString('en-US');

/** The price, counting to its new value from the one on the screen. */
function Ticking({ value }: { value: number }) {
  return (
    <Text variant="title" tone="onInk" tabular>
      {num(useCountUp(value, 420))}
    </Text>
  );
}

export function LiftCalculator({ list, modes, start }: { list: liftPrices.LiftPriceList; modes: Mode[]; start: Partial<Wish> & { mode?: Mode } }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const say = (key: string, vars?: Record<string, string | number>) => t(`projects.calculator.${key}`, vars);
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>(start.mode && modes.includes(start.mode) ? start.mode : modes[0]);
  const monthly = mode === 'maintenance';
  const [wish, setWish] = useState<Wish>({ building: 'RESIDENTIAL', floors: 5, tier: 'STANDARD', capacity: null, doors: null, machine: null, ...without(start) });
  const change = (patch: Partial<Wish>) => setWish((w) => ({ ...w, ...patch }));
  const [flatsPerFloor, setFlatsPerFloor] = useState(2);

  const lift = wishedLift(list, wish);
  const { floors } = lift;
  const estimate = (tier: Tier) => (monthly ? maintenanceEstimate(list, tier, floors) : liftEstimate(list, wishedLift(list, wish, tier)));
  const range = estimate(wish.tier);
  const cabins = cabinsFor(list, wish.tier, floors);
  const perFloor = monthly ? null : priceChange(list, lift, { floors: floors + 1 });
  const flats = flatsPerFloor * floors;
  const part = range && liftPrices.perFlat(range, flats);

  const short = (n: number) => (n >= 1_000_000 ? say('million', { n: Number((n / 1_000_000).toFixed(2)) }) : say('thousand', { n: num(n / 1000) }));
  /** «يزيد 180,000», «يوفّر 54,000»: what an option does to the price. */
  const effect = (by: number) => {
    const n = Math.round(Math.abs(by) / 1000) * 1000;
    return n === 0 ? say('same') : say(by > 0 ? 'adds' : 'saves', { by: num(n) });
  };
  const persons = (cabin: liftPrices.LiftCapacity) => say('persons', { count: LIFT_PERSONS[cabin] });
  const countFloors = (n: number) => say('floorsCount', { count: n });
  const spec = (l: { doors: liftPrices.LiftDoors; machine: liftPrices.LiftMachine }) => joinList([say('doorsAre', { doors: say(`doors.${l.doors}`) }), say('machineIs', { machine: say(`machines.${l.machine}`) })]);
  /** The same lift with one part changed: whether it is offered, and what it does to the price. */
  const option = (other: Partial<liftPrices.LiftChoice>, selected: boolean, limit: number) => {
    const by = priceChange(list, lift, other);
    return { selected, disabled: !selected && by === null, change: selected ? say('chosen') : by !== null ? effect(by) : floors > limit ? say('upTo', { floors: countFloors(limit) }) : say('byQuoteShort') };
  };

  const request = () =>
    router.push(
      technicianRequestHref({
        service: mode,
        floors,
        buildingType: wish.building,
        // The cabin and the rest only describe a new lift.
        ...(monthly ? {} : { capacityKg: Number(lift.capacity), doorType: lift.doors, machineType: lift.machine, tier: lift.tier }),
      }),
    );
  const share = () => {
    if (!range) return;
    const said = monthly
      ? say('shareMonthly', { stops: say('stops', { count: stopsOf(floors) }), low: num(range.low), high: num(range.high) })
      : say('shareLift', { floors: countFloors(floors), persons: persons(lift.capacity), spec: spec(lift), low: num(range.low), high: num(range.high) });
    const page = monthly ? '/elevator-price/maintenance-monthly-cost' : '/elevator-price-calculator';
    const address = liftPrices.liftAddress(monthly ? { floors, tier: wish.tier, building: wish.building } : { ...lift, building: wish.building });
    void Share.share({ message: `${said}\n${config.webUrl}${page}#${address}` }).catch(() => undefined);
  };

  const from = (r: liftPrices.LiftRange | null) => (r ? `${num(r.low)} ${say('to')} ${num(r.high)}` : say('byQuoteShort'));

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          <View style={styles.fill}>
            <Text variant="small" tone="muted" numberOfLines={1}>
              {joinList([say(`tiers.${wish.tier}`), countFloors(floors)])}
            </Text>
            <Text variant="bodyStrong" tabular numberOfLines={1} adjustsFontSizeToFit>
              {from(range)}
            </Text>
          </View>
          <Button label={say('request')} variant="electric" onPress={request} />
        </View>
      }
    >
      {modes.length > 1 ? <SegmentedTabs options={modes.map((m) => ({ key: m, label: say(m) }))} value={mode} onChange={setMode} /> : null}

      <View style={[styles.panel, { backgroundColor: c.ink, borderRadius: theme.radius.xl }]}>
        <View>
          <View style={styles.top}>
            <Text variant="caption" tone="onInkMuted" style={styles.fill}>
              {say(monthly ? 'monthly' : 'price')}
            </Text>
            {range ? <Moved value={range.low} key={mode} /> : null}
            {range ? (
              <Pressable onPress={share} accessibilityRole="button" accessibilityLabel={say('share')} hitSlop={10} style={({ pressed }) => [styles.share, { opacity: pressed ? 0.6 : 1 }]}>
                <Icon name="share-social-outline" size={20} color={c.onInk} />
              </Pressable>
            ) : null}
          </View>
          {range ? (
            <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${from(range)} ${say('currency')}`} style={styles.price}>
              <Ticking value={range.low} />
              <Text variant="body" tone="onInkMuted">
                {say('to')}
              </Text>
              <Ticking value={range.high} />
              <Text variant="body" tone="onInkMuted">
                {say('currency')}
              </Text>
            </View>
          ) : (
            <Text variant="body" tone="onInk">
              {say('byQuote')}
            </Text>
          )}
          {range && monthly ? (
            <Text variant="caption" tone="onInkMuted" tabular>
              {say('yearly', { low: num(range.low * 12), high: num(range.high * 12) })}
            </Text>
          ) : null}
        </View>

        <InkSegments
          label={say('building')}
          value={wish.building}
          options={LIFT_BUILDINGS.map((b) => ({ key: b, title: say(`buildings.${b}`) }))}
          onChange={(building) => setWish((w) => liftPrices.inBuilding(w, building))}
        />

        <LiftDrawing
          width={Math.min(440, width - 2 * theme.spacing.lg - 2 * PANEL)}
          building={wish.building}
          floors={floors}
          persons={monthly ? null : LIFT_PERSONS[lift.capacity]}
          doors={lift.doors}
          machine={lift.machine}
          onFloors={(n) => change({ floors: n })}
          words={{ pull: say('pull'), value: joinList([countFloors(floors), say('stops', { count: stopsOf(floors) })]), stops: say('stops', { count: stopsOf(floors) }), up: say('floorUp'), down: say('floorDown') }}
        />
        {perFloor ? (
          <Text variant="small" tone="onInkMuted" center tabular>
            {say('perFloor', { by: num(perFloor) })}
          </Text>
        ) : null}

        {monthly ? null : (
          <View style={styles.parts}>
            <Part label={say('cabin')} value={persons(lift.capacity)} onNext={cabins.length > 1 ? () => change({ capacity: next(cabins, lift.capacity) }) : null} />
            <Part label={say('door')} value={say(`doors.${lift.doors}`)} onNext={priceChange(list, lift, { doors: next(DOORS, lift.doors) }) === null ? null : () => change({ doors: next(DOORS, lift.doors) })} />
            <Part label={say('machine')} value={say(`machines.${lift.machine}`)} onNext={priceChange(list, lift, { machine: next(MACHINES, lift.machine) }) === null ? null : () => change({ machine: next(MACHINES, lift.machine) })} />
          </View>
        )}

        <InkSegments
          label={say('tier')}
          value={wish.tier}
          options={LIFT_TIERS.map((k) => {
            const r = estimate(k);
            return { key: k, title: say(`tiers.${k}`), under: r ? (monthly ? num(r.low) : short(r.low)) : say('byQuoteShort') };
          })}
          onChange={(tier) => change({ tier })}
        />

        {part && !monthly && wish.building === 'RESIDENTIAL' ? (
          <View style={[styles.flats, { borderTopColor: c.inkRing }]}>
            <View style={styles.fill}>
              <Text variant="caption" tone="onInkMuted">
                {say('flatShare', { flats: say('flats', { count: flats }) })}
              </Text>
              <Text variant="bodyStrong" tone="onInk" tabular>
                {from(part)}
              </Text>
            </View>
            <InkStepper value={flatsPerFloor} min={1} max={12} label={say('flatsPerFloor')} under={say('inFloor')} up={say('flatUp')} down={say('flatDown')} onChange={setFlatsPerFloor} />
          </View>
        ) : null}
        {range ? (
          <Text variant="small" tone="onInkMuted">
            {say('disclaimer')}
          </Text>
        ) : null}
      </View>

      {monthly ? (
        <MonthlyTable list={list} floors={floors} tier={wish.tier} />
      ) : (
        <>
          <Card>
            <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={say('cabinSize')}>
              <View>
                <Text variant="subheading">{say('cabinSize')}</Text>
                {wish.capacity && Number(lift.capacity) > Number(wish.capacity) ? (
                  <Text variant="caption" tone="muted">
                    {say('cabinRaised', { small: persons(wish.capacity), floors: countFloors(list.maxFloors[wish.capacity]) })}
                  </Text>
                ) : null}
              </View>
              <View style={styles.cabins}>
                {LIFT_CAPACITIES.map((cabin) => (
                  <Option
                    key={cabin}
                    tall
                    picture={<CabinPlan capacity={cabin} />}
                    title={persons(cabin)}
                    hint={say('cabinHint', { kg: cabin, size: CABIN_SIZE[cabin].join(' × ') })}
                    {...option({ capacity: cabin }, lift.capacity === cabin, list.maxFloors[cabin])}
                    onPress={() => change({ capacity: cabin })}
                  />
                ))}
              </View>
            </View>
          </Card>
          <Card>
            <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={say('landingDoors')}>
              <Text variant="subheading">{say('landingDoors')}</Text>
              {DOORS.map((d) => (
                <Option key={d} picture={<DoorPicture doors={d} open={lift.doors === d} />} title={say(`doors.${d}`)} hint={say(`doorHints.${d}`)} {...option({ doors: d }, lift.doors === d, Infinity)} onPress={() => change({ doors: d })} />
              ))}
            </View>
          </Card>
          <Card>
            <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={say('machine')}>
              <Text variant="subheading">{say('machine')}</Text>
              {MACHINES.map((m) => (
                <Option
                  key={m}
                  picture={<MachinePicture machine={m} />}
                  title={say(`machines.${m}`)}
                  hint={say(`machineHints.${m}`)}
                  {...option({ machine: m }, lift.machine === m, m === 'GEARED' ? list.gearedMaxFloors : Infinity)}
                  onPress={() => change({ machine: m })}
                />
              ))}
            </View>
          </Card>
          <Card>
            <Text variant="subheading">{say('tierWhat')}</Text>
            <Text variant="caption" tone="muted">
              {say('tierWhatHint')}
            </Text>
            {LIFT_TIERS.map((k, i) => {
              const own = wishedLift(list, { ...wish, doors: null, machine: null }, k);
              const r = liftEstimate(list, own);
              const on = wish.tier === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => change({ tier: k, doors: null, machine: null })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  style={({ pressed }) => [styles.package, { borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.divider, opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={styles.fill}>
                    <View style={styles.name}>
                      <Text variant="bodyStrong">{say(`tiers.${k}`)}</Text>
                      {on ? <Icon name="checkmark" size={16} color={c.actionText} /> : null}
                    </View>
                    <Text variant="small" tone="muted">
                      {joinList([say(`origins.${k}`), spec(own)])}
                    </Text>
                  </View>
                  <View>
                    <Text variant="bodyStrong" tabular>
                      {r ? num(r.low) : say('byQuoteShort')}
                    </Text>
                    {r ? (
                      <Text variant="small" tone="muted" tabular>
                        {say('upToPrice', { high: num(r.high) })}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </>
      )}
      {wish.building === 'HOSPITAL' && !monthly ? (
        <Text variant="caption" tone="muted">
          {say('hospital')}
        </Text>
      ) : null}
    </Screen>
  );
}

const without = ({ mode: _mode, ...wish }: Partial<Wish> & { mode?: Mode }): Partial<Wish> => wish;

/** A month of maintenance by number of stops, with the visitor's own lift marked. */
function MonthlyTable({ list, floors, tier }: { list: liftPrices.LiftPriceList; floors: number; tier: Tier }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const say = (key: string, vars?: Record<string, string | number>) => t(`projects.calculator.${key}`, vars);
  const band = liftPrices.maintenanceBandOf(stopsOf(floors));
  // Any height of a band stands for it: 4, 9 and 10 floors are 5, 10 and 11 stops.
  const heights = { upTo5: 4, from6To10: 9, from11: 10 } as const;
  return (
    <Card>
      <Text variant="subheading">{say('monthlyTable')}</Text>
      <View style={[styles.line, { borderTopWidth: 0 }]}>
        <Text variant="small" tone="muted" style={styles.first}>
          {say('stopsHead')}
        </Text>
        {LIFT_TIERS.map((k) => (
          <Text key={k} variant="small" tone="muted" style={styles.fill}>
            {say(`tiers.${k}`)}
          </Text>
        ))}
      </View>
      {LIFT_MAINTENANCE_BANDS.map((b) => (
        <View key={b} style={[styles.line, { borderTopColor: c.divider, backgroundColor: b === band ? c.actionSoft : undefined }]}>
          <Text variant="label" style={styles.first}>
            {say(`bands.${b}`)}
          </Text>
          {LIFT_TIERS.map((k) => {
            const r = maintenanceEstimate(list, k, heights[b]);
            const own = b === band && k === tier;
            return (
              <View key={k} style={styles.fill}>
                <Text variant={own ? 'bodyStrong' : 'body'} tabular style={own ? { color: c.actionText, fontWeight: '700' } : undefined}>
                  {r ? num(r.low) : say('byQuoteShort')}
                </Text>
                {r ? (
                  <Text variant="small" tone="muted" tabular>
                    {say('upToPrice', { high: num(r.high) })}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

const PANEL = 16;
const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  panel: { padding: PANEL, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  share: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  parts: { flexDirection: 'row', gap: 8 },
  flats: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  choices: { gap: 12 },
  cabins: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  package: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  first: { width: 96, paddingStart: 4 },
});
