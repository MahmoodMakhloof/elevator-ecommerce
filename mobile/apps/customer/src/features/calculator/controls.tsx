/** What the lift calculator is pressed with: choices on the navy panel, and pictured ones on the cards under it. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, liftPrices, useI18n, useReducedMotion, useTheme } from '@montra/core';
import { LandingDoor, MachineSketch } from './LiftDrawing';

/** One of a few in one line on the panel; the chosen one is filled. `under` is a price. */
export function InkSegments<K extends string>({ label, value, options, onChange }: { label: string; value: K; options: { key: K; title: string; under?: string }[]; onChange: (key: K) => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.segments, { backgroundColor: c.ink2, borderRadius: theme.radius.md }]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            accessibilityLabel={o.under ? `${o.title}، ${o.under}` : o.title} // i18n-ignore: the Arabic comma only separates what is read out
            style={({ pressed }) => [styles.segment, { borderRadius: theme.radius.sm, backgroundColor: on ? c.onInk : 'transparent', opacity: pressed ? 0.8 : 1 }]}
          >
            <Text variant="label" center style={{ color: on ? c.onSignal : c.onInkMuted }} numberOfLines={1}>
              {o.title}
            </Text>
            {o.under ? (
              <Text variant="small" center tabular style={{ color: on ? c.onSignal : c.onInkFaint }} numberOfLines={1}>
                {o.under}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A part of the lift as it is now; pressing it moves to the next kind, on the drawing and in the price. */
export function Part({ label, value, onNext }: { label: string; value: string; onNext: (() => void) | null }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  return (
    <Pressable
      onPress={onNext ?? undefined}
      disabled={!onNext}
      accessibilityRole="button"
      accessibilityLabel={onNext ? t('projects.calculator.change', { part: label, value }) : `${label}: ${value}`}
      style={({ pressed }) => [styles.part, { borderRadius: theme.radius.md, borderColor: onNext ? c.inkRing : 'transparent', opacity: pressed ? 0.75 : 1 }]}
    >
      <View style={styles.partTop}>
        <Text variant="small" tone="onInkMuted">
          {label}
        </Text>
        {onNext ? <Icon name="refresh-outline" size={12} color={c.onInkMuted} /> : null}
      </View>
      <Text variant="label" tone="onInk">
        {value}
      </Text>
    </Pressable>
  );
}

/** How far the price has just moved, said once and gone; several floors on one pull are one move. */
export function Moved({ value }: { value: number }) {
  const theme = useTheme();
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const [by, setBy] = useState(0);
  const last = useRef(value);
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (value === last.current) return;
    const wait = setTimeout(() => {
      setBy(value - last.current);
      last.current = value;
      shown.stopAnimation();
      Animated.sequence([
        Animated.timing(shown, { toValue: 1, duration: reduced ? 0 : 180, useNativeDriver: true }),
        Animated.delay(1700),
        Animated.timing(shown, { toValue: 0, duration: reduced ? 0 : 400, useNativeDriver: true }),
      ]).start();
    }, 260);
    return () => clearTimeout(wait);
  }, [value, reduced, shown]);
  if (!by) return null;
  return (
    <Animated.View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.moved, { backgroundColor: theme.colors.ink3, opacity: shown }]}>
      <Text variant="small" tone="onInk" tabular>
        {t(by > 0 ? 'projects.calculator.up' : 'projects.calculator.down', { by: Math.abs(by).toLocaleString('en-US') })}
      </Text>
    </Animated.View>
  );
}

/** A number with a button on each side, on the panel. */
export function InkStepper({ value, min, max, label, under, up, down, onChange }: { value: number; min: number; max: number; label: string; under: string; up: string; down: string; onChange: (n: number) => void }) {
  const c = useTheme().colors;
  const button = (name: string, icon: 'add' | 'remove', to: number) => {
    const off = to < min || to > max;
    return (
      <Pressable onPress={() => onChange(to)} disabled={off} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ disabled: off }} style={({ pressed }) => [styles.step, { opacity: off ? 0.4 : pressed ? 0.6 : 1 }]}>
        <Icon name={icon} size={18} color={c.onInk} />
      </Pressable>
    );
  };
  return (
    <View accessibilityLabel={label} style={styles.stepper}>
      {button(up, 'add', value + 1)}
      <View style={styles.stepValue}>
        <Text variant="subheading" tone="onInk" tabular center>
          {value}
        </Text>
        <Text variant="small" tone="onInkMuted" center>
          {under}
        </Text>
      </View>
      {button(down, 'remove', value - 1)}
    </View>
  );
}

/** A kind of a part, pictured, with what choosing it does to the price. */
export function Option({ picture, title, hint, change, selected, disabled, tall, onPress }: { picture: ReactNode; title: string; hint: string; change: string; selected: boolean; disabled?: boolean; tall?: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected, disabled: !!disabled }}
      accessibilityLabel={[title, hint, change].join('. ')}
      style={({ pressed }) => [
        styles.option,
        tall ? styles.tall : styles.wide,
        { borderRadius: theme.radius.md, borderColor: selected ? c.action : c.border, borderWidth: selected ? 1.5 : 1, backgroundColor: selected ? c.actionSoft : disabled ? c.muted : c.card, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={{ opacity: disabled ? 0.45 : 1 }}>{picture}</View>
      <View style={tall ? undefined : styles.fill}>
        <Text variant="label">{title}</Text>
        <Text variant="small" tone="muted">
          {hint}
        </Text>
        <Text variant="small" tabular style={{ color: selected ? c.actionText : disabled ? c.textMuted : c.text, fontWeight: '700' }}>
          {change}
        </Text>
      </View>
      {selected ? (
        <View style={tall ? styles.corner : undefined}>
          <Icon name="checkmark" size={18} color={c.actionText} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** Usual inside sizes of each cabin in metres: the door's side, then the depth. */
export const CABIN_SIZE: Record<liftPrices.LiftCapacity, [string, string]> = { '320': ['1', '1'], '450': ['1', '1.25'], '630': ['1.1', '1.4'], '1000': ['1.1', '2.1'] };

/** The cabin from above with its passengers standing in it; every picture is on one scale. */
export function CabinPlan({ capacity }: { capacity: liftPrices.LiftCapacity }) {
  const c = useTheme().colors;
  const [side, depth] = CABIN_SIZE[capacity].map((m) => Number(m) * 30);
  const people = liftPrices.LIFT_PERSONS[capacity];
  const rows = people > 8 ? 3 : 2;
  return (
    <View style={[styles.plan, { width: 72 }]}>
      <View style={{ width: depth, height: side, borderWidth: 1.5, borderColor: c.textMuted, borderRadius: 2, backgroundColor: c.muted, justifyContent: 'space-evenly' }}>
        <View style={{ position: 'absolute', start: -2, top: side * 0.2, width: 3, height: side * 0.55, backgroundColor: c.action }} />
        {Array.from({ length: rows }, (_, r) => (
          <View key={r} style={styles.people}>
            {Array.from({ length: Math.floor(people / rows) + (r < people % rows ? 1 : 0) }, (_x, i) => (
              <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.action }} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

export function DoorPicture({ doors, open }: { doors: liftPrices.LiftDoors; open: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  const v = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    const anim = Animated.timing(v, { toValue: open ? 1 : 0, duration: 280, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [open, v]);
  return (
    <View style={[styles.plate, { backgroundColor: c.ink, borderRadius: theme.radius.sm }]}>
      <View style={{ width: 26, height: 42, backgroundColor: c.action }}>
        <LandingDoor doors={doors} w={26} h={42} open={v} colors={c} />
      </View>
    </View>
  );
}

export function MachinePicture({ machine }: { machine: liftPrices.LiftMachine }) {
  const theme = useTheme();
  const c = theme.colors;
  // The sheave is drawn around its start edge, so each machine is moved to stand in the middle.
  return (
    <View style={[styles.plate, { backgroundColor: c.ink, borderRadius: theme.radius.sm }]}>
      <View style={{ start: machine === 'GEARED' ? 4 : 17 }}>
        <MachineSketch machine={machine} u={(n) => n * 1.25} colors={c} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  segments: { flexDirection: 'row', padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 4 },
  part: { flex: 1, minHeight: 84, justifyContent: 'center', gap: 2, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  partTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moved: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  step: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 48 },
  option: { padding: 12, gap: 10 },
  wide: { flexDirection: 'row', alignItems: 'center' },
  tall: { flexBasis: '47%', flexGrow: 1 },
  corner: { position: 'absolute', top: 10, end: 10 },
  // Pictures, not layouts: left to right in Arabic too.
  plan: { height: 36, justifyContent: 'center', direction: 'ltr' },
  people: { flexDirection: 'row', justifyContent: 'space-evenly' },
  plate: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', direction: 'ltr' },
});
