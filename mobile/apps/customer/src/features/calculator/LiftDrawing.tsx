/**
 * The visitor's building, drawn as he describes it (the twin of the site's components/calculator/LiftDrawing.tsx). Its
 * roof is pulled up or down to change the floors, and pressing a floor brings the car to it. The doors, the machine and
 * the cabin's size are the ones he chose. Plain views: the apps carry no SVG.
 */
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Icon, Text, liftPrices, useReducedMotion, useTheme, type ColorTokens } from '@montra/core';

type Building = liftPrices.LiftBuilding;
const { stopsOf } = liftPrices;

/* The drawing's own units, scaled to its width. */
const W = 320;
const H = 260;
const GROUND = 238;
/** Room over the tallest building for the machine and the hand that pulls the roof. */
const TOP = 46;
const WALL = { x: 94, w: 132 };
const SHAFT = { x: 143, w: 34 };
const CAR = { x: 147, w: 22 };
const PIT = 8;
const storey = (floors: number) => Math.min(27, (GROUND - TOP) / stopsOf(floors));
const doorway = (h: number) => Math.max(3, Math.min(h - 4, 22));
/** Every height the building can have: the scale of the car's way. */
const FAR = liftPrices.MAX_LIFT_FLOORS;

/** Fades in once: a storey that was just added. */
function Appear({ style, children }: { style: ViewStyle; children: ReactNode }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    const anim = Animated.timing(v, { toValue: 1, duration: reduced ? 0 : 280, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [reduced, v]);
  return <Animated.View style={[style, { opacity: v }]}>{children}</Animated.View>;
}

/** A landing door: a hinged leaf with a glass strip, or two panels that part as `open` goes from 0 to 1. */
export function LandingDoor({ doors, w, h, open, colors: c }: { doors: liftPrices.LiftDoors; w: number; h: number; open?: Animated.Value; colors: ColorTokens }) {
  const aside = (left: number) => (open ? open.interpolate({ inputRange: [0, 1], outputRange: [1, left] }) : 1);
  // In a tower a door is a few dots high: a plain bar, not an outline.
  const leaf = h < 9 ? ({ height: h - 1, backgroundColor: c.inkRing } as const) : ({ height: h, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: c.onInkFaint, backgroundColor: c.ink } as const);
  if (doors === 'SEMI_AUTOMATIC')
    return (
      <Animated.View style={[leaf, { width: w, transformOrigin: 'left', transform: [{ scaleX: aside(0.16) }] }]}>
        {h > 9 ? (
          <>
            <View style={[styles.abs, { start: w * 0.36, top: h * 0.18, width: w * 0.2, height: h * 0.42, backgroundColor: c.inkRing }]} />
            <View style={[styles.abs, { start: w * 0.76, top: h * 0.44, width: Math.max(1, w * 0.07), height: h * 0.18, backgroundColor: c.onInkMuted }]} />
          </>
        ) : null}
      </Animated.View>
    );
  return (
    <View style={styles.row}>
      <Animated.View style={[leaf, { width: w / 2, transformOrigin: 'left', transform: [{ scaleX: aside(0.14) }] }]} />
      <Animated.View style={[leaf, { width: w / 2, transformOrigin: 'right', transform: [{ scaleX: aside(0.14) }] }]} />
    </View>
  );
}

/** The machine over the shaft, its sheave centred on the start edge of a box 28 units wide: a motor behind a gearbox, or one flat disc. */
export function MachineSketch({ machine, u, colors: c }: { machine: liftPrices.LiftMachine; u: (n: number) => number; colors: ColorTokens }) {
  const at = (x: number, y: number, w: number, h: number, round = 1): ViewStyle => ({ position: 'absolute', start: u(x), bottom: u(y), width: u(w), height: u(h), borderRadius: u(round) });
  const steel = { backgroundColor: c.ink3, borderWidth: 1, borderColor: c.onInkFaint };
  const wheel = { backgroundColor: c.ink, borderWidth: 1, borderColor: c.onInk };
  return (
    <View style={{ width: u(28), height: u(20) }}>
      {machine === 'GEARED' ? (
        <>
          <View style={[at(13, 4, 14, 9, 1.5), steel]} />
          {[17, 20, 23].map((x) => (
            <View key={x} style={[at(x, 5.5, 0.8, 6), { backgroundColor: c.onInkFaint }]} />
          ))}
          <View style={[at(4, 3, 9, 13), steel]} />
          <View style={[at(-6, 3, 12, 12, 6), wheel]} />
          <View style={[at(-1.6, 7.4, 3.2, 3.2, 2), { backgroundColor: c.onInk }]} />
          <View style={[at(-8, 1, 36, 0.8), { backgroundColor: c.onInkFaint }]} />
        </>
      ) : (
        <>
          <View style={[at(-8.5, 1.5, 17, 17, 9), steel]} />
          <View style={[at(-5.6, 4.4, 11.2, 11.2, 6), wheel]} />
          <View style={[at(-2, 8, 4, 4, 2), { backgroundColor: c.onInk }]} />
          <View style={[at(-9, 0.6, 18, 0.8), { backgroundColor: c.onInkFaint }]} />
        </>
      )}
    </View>
  );
}

/** One storey's front, drawn again only when its height or the kind of building changes. */
const Storey = memo(function Storey({ building, ground, h, k, colors: c }: { building: Building; ground: boolean; h: number; k: number; colors: ColorTokens }) {
  const u = (n: number) => n * k;
  const glass = { backgroundColor: c.ink3 };
  const pane = (key: string, x: number, y: number, w: number, tall: number, style: ViewStyle = glass) => (
    <View key={key} style={[styles.abs, { start: u(x), top: u(h * y), width: u(w), height: u(h * tall) }, style]} />
  );
  // Both sides of the shaft, measured from the wall.
  const sides = [5, SHAFT.x + SHAFT.w - WALL.x + 5];
  const w = 39;
  const home = building === 'RESIDENTIAL' || building === 'VILLA';
  if (h < 11) return <>{sides.map((x) => pane(`${x}`, x + 3, 0.25, w - 6, 0.45))}</>;
  if (ground)
    return (
      <>
        {pane('door', sides[0] + (home ? 12 : 0), 0.26, home ? 14 : w, 0.74)}
        {pane('shop', sides[1], 0.34, w, building === 'VILLA' ? 0.36 : 0.66)}
      </>
    );
  if (building === 'RESIDENTIAL')
    return (
      <>
        {sides.flatMap((x, i) => [
          pane(`${x}a`, x + 3, 0.22, 13, 0.42),
          pane(`${x}b`, x + 23, 0.22, 13, 0.42),
          pane(`${x}c`, i ? x + 21 : x + 1, 0.56, 17, 0.24, { backgroundColor: c.ink, borderWidth: StyleSheet.hairlineWidth, borderColor: c.onInkFaint }),
        ])}
      </>
    );
  if (building === 'VILLA') return <>{sides.flatMap((x) => [pane(`${x}a`, x + 5, 0.22, 14, 0.5), pane(`${x}b`, x + 20, 0.22, 14, 0.5)])}</>;
  return <>{sides.flatMap((x) => [0, 1, 2].map((i) => pane(`${x}${i}`, x + i * 13.3, 0.2, 12.4, 0.52)))}</>;
});

export function LiftDrawing({
  width,
  building,
  floors,
  persons,
  doors,
  machine,
  onFloors,
  words,
}: {
  width: number;
  building: Building;
  floors: number;
  /** Written on the car; null for a lift already there. */
  persons: number | null;
  doors: liftPrices.LiftDoors;
  machine: liftPrices.LiftMachine;
  onFloors: (floors: number) => void;
  words: { pull: string; value: string; stops: string; up: string; down: string };
}) {
  const c = useTheme().colors;
  const reduced = useReducedMotion();
  const k = width / W;
  const u = (n: number) => n * k;
  const { min, max } = liftPrices.floorsOf(building);
  const h = storey(floors);
  const roof = GROUND - stopsOf(floors) * h;
  const door = doorway(h);
  const stops = Array.from({ length: stopsOf(floors) }, (_, i) => i);

  // The roof slides to its new height; the car goes by floors, whatever a floor's height is.
  const roofAt = useRef(new Animated.Value(roof)).current;
  useEffect(() => {
    const slide = Animated.timing(roofAt, { toValue: roof, duration: reduced ? 0 : 220, easing: Easing.out(Easing.quad), useNativeDriver: true });
    slide.start();
    return () => slide.stop();
  }, [roof, reduced, roofAt]);
  const car = useRef(new Animated.Value(floors)).current;
  const open = useRef(new Animated.Value(1)).current;
  const [stands, setStands] = useState(floors);
  const from = useRef(floors);
  const ride = (to: number) => {
    const ms = Math.min(1300, 260 + 90 * Math.abs(to - from.current));
    from.current = to;
    if (reduced) {
      car.setValue(to);
      setStands(to);
      return;
    }
    // The doors close, the car goes, the doors open there. A new ride stops the one on its way.
    Animated.timing(open, { toValue: 0, duration: 200, useNativeDriver: true }).start((shut) => {
      if (!shut.finished) return;
      setStands(to);
      Animated.timing(car, { toValue: to, duration: ms, easing: Easing.bezier(0.45, 0.05, 0.35, 1), useNativeDriver: true }).start((there) => {
        if (there.finished) Animated.timing(open, { toValue: 1, duration: 260, useNativeDriver: true }).start();
      });
    });
  };
  const built = useRef(floors);
  useEffect(() => {
    if (built.current === floors) return;
    built.current = floors;
    ride(floors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floors]);

  // The hand on the roof: the roof stays under the finger, a floor as far as it is drawn.
  const now = useRef({ floors, min, max, k, onFloors });
  now.current = { floors, min, max, k, onFloors };
  const hand = useRef({ floors, y: 0 });
  const set = (n: number) => onFloors(Math.min(max, Math.max(min, n)));
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          hand.current = { floors: now.current.floors, y: 0 };
        },
        onPanResponderMove: (_, g) => {
          const held = hand.current;
          const { min: least, max: most, k: scale } = now.current;
          for (;;) {
            const step = Math.max(9, storey(held.floors) * scale);
            const way = Math.sign(held.y - g.dy);
            if (Math.abs(held.y - g.dy) < step || held.floors + way < least || held.floors + way > most) break;
            held.floors += way;
            held.y -= way * step;
          }
          if (held.floors !== now.current.floors) now.current.onFloors(held.floors);
        },
      }),
    [],
  );

  const line = { backgroundColor: c.onInkFaint };
  const button = (label: string, icon: 'add' | 'remove', to: number) => (
    <Pressable
      onPress={() => set(to)}
      disabled={to < min || to > max}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: to < min || to > max }}
      style={({ pressed }) => [styles.step, { borderColor: c.inkRing, opacity: to < min || to > max ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      <Icon name={icon} size={20} color={c.onInk} />
    </Pressable>
  );

  return (
    <View style={[styles.box, { width, height: u(H) }]}>
      <View style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none">
        <View style={[styles.abs, line, { start: u(14), width: u(292), top: u(GROUND), height: 1 }]} />
        {stops.map((i) => (
          <Appear
            key={i}
            style={{ position: 'absolute', start: u(WALL.x), width: u(WALL.w), top: u(GROUND - (i + 1) * h), height: u(h), backgroundColor: c.ink2, borderTopWidth: StyleSheet.hairlineWidth * 2, borderColor: c.inkRing }}
          >
            <Storey building={building} ground={i === 0} h={h} k={k} colors={c} />
          </Appear>
        ))}

        <View style={[styles.shaft, { start: u(SHAFT.x), width: u(SHAFT.w), top: u(roof), height: u(GROUND + PIT - roof), backgroundColor: c.ink }]}>
          {[2, CAR.x + CAR.w + 2 - SHAFT.x].map((x) => (
            <View key={x} style={[styles.abs, { start: u(x), width: 1, top: 0, bottom: 0, backgroundColor: c.inkRing }]} />
          ))}
          {/* The counterweight goes the other way. */}
          <Animated.View
            style={[styles.abs, { start: u(29.4), bottom: u(PIT), width: u(3.6), height: u(door), transform: [{ translateY: car.interpolate({ inputRange: [0, FAR], outputRange: [-floors * u(h), (FAR - floors) * u(h)] }) }] }]}
          >
            <View style={[styles.rope, line, { height: u(H), bottom: u(door), start: u(1.6) }]} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.onInkFaint }]} />
          </Animated.View>
          <Animated.View
            style={[styles.abs, { start: u(CAR.x - SHAFT.x), bottom: u(PIT), width: u(CAR.w), height: u(door), transform: [{ translateY: car.interpolate({ inputRange: [0, FAR], outputRange: [0, -FAR * u(h)] }) }] }]}
          >
            <View style={[styles.rope, { backgroundColor: c.onInkMuted, height: u(H), bottom: u(door), start: u(CAR.w / 2) }]} />
            <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.action }]}>
              {door > 13 && persons ? (
                <Text variant="small" tabular style={{ color: c.onAction, fontWeight: '700', fontSize: Math.min(14, u(12)), lineHeight: u(door) }}>
                  {persons}
                </Text>
              ) : null}
            </View>
          </Animated.View>
          <View style={[StyleSheet.absoluteFill, styles.edge, { borderColor: c.inkRing }]} />
        </View>
        {stops.map((i) => (
          <View key={i} style={[styles.abs, { start: u(CAR.x), top: u(GROUND - i * h - door) }]}>
            <LandingDoor doors={doors} w={u(CAR.w)} h={u(door)} open={i === stands ? open : undefined} colors={c} />
          </View>
        ))}

        {/* The roof and its machine room. */}
        <Animated.View style={[styles.abs, { top: 0, start: 0, end: 0, transform: [{ translateY: Animated.multiply(roofAt, k) }] }]}>
          <View style={[styles.abs, { start: u(WALL.x - 4), width: u(WALL.w + 8), top: -1, height: 2, backgroundColor: c.onInk }]} />
          <View style={[styles.abs, { start: u(146), width: u(46), top: u(-22), height: u(22), backgroundColor: c.ink2, borderWidth: 1, borderBottomWidth: 0, borderColor: c.inkRing }]} />
          <View style={[styles.abs, { start: u(CAR.x + CAR.w / 2), top: u(-20) }]}>
            <MachineSketch machine={machine} u={u} colors={c} />
          </View>
          {building === 'HOSPITAL' ? (
            <>
              <View style={[styles.abs, { start: u(207.4), top: u(-17), width: u(3.4), height: u(12), backgroundColor: c.onInkMuted }]} />
              <View style={[styles.abs, { start: u(203), top: u(-12.7), width: u(12), height: u(3.4), backgroundColor: c.onInkMuted }]} />
            </>
          ) : null}
        </Animated.View>

        {/* What is counted and priced is the stops, one more than the floors. */}
        <View style={[styles.abs, line, { start: u(243), width: 1, top: u(roof + h), height: u(GROUND - roof - h) }]} />
        <View style={[styles.abs, line, { start: u(238), width: u(10), top: u(roof + h), height: 1 }]} />
        <View style={[styles.abs, styles.center, { start: u(249), end: 0, top: u(roof + h), height: u(GROUND - roof - h) }]}>
          <Text variant="small" tone="onInkMuted" center>
            {words.stops}
          </Text>
        </View>
      </View>

      {stops.map((i) => (
        <Pressable
          key={i}
          accessible={false}
          importantForAccessibility="no"
          onPress={() => ride(i)}
          style={[styles.abs, { start: u(WALL.x), width: u(WALL.w), top: u(GROUND - (i + 1) * h), height: u(h) }]}
        />
      ))}

      <View style={[styles.abs, styles.count, { start: 0, width: u(88), top: 0, bottom: 0 }]}>
        {button(words.up, 'add', floors + 1)}
        <Text variant="title" tone="onInk" tabular center>
          {floors}
        </Text>
        {button(words.down, 'remove', floors - 1)}
      </View>

      <Animated.View
        {...pan.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={words.pull}
        accessibilityValue={{ min, max, now: floors, text: words.value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(floors + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        style={[styles.abs, { start: u(WALL.x), width: u(WALL.w), top: -40, height: 52, transform: [{ translateY: Animated.multiply(roofAt, k) }] }]}
      >
        <View style={[styles.hand, { backgroundColor: c.action }]}>
          <Icon name="chevron-up" size={14} color={c.onAction} />
          <Icon name="chevron-down" size={14} color={c.onAction} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A drawing, not a layout: left to right in Arabic too, so `start` is its left side.
  box: { direction: 'ltr', alignSelf: 'center' },
  abs: { position: 'absolute' },
  row: { flexDirection: 'row' },
  center: { alignItems: 'center', justifyContent: 'center' },
  shaft: { position: 'absolute', overflow: 'hidden' },
  edge: { borderWidth: StyleSheet.hairlineWidth * 2 },
  rope: { position: 'absolute', width: 1 },
  count: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  step: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  hand: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
