/**
 * The approved customer illustration (S-Customer hero): an elevator door in a
 * shaft, the floor display, warm cabin light between the doors and the call
 * panel — flat, identity colours, no faces. Drawn with Views (no SVG
 * dependency); purely decorative, hidden from screen readers.
 */

import { View } from 'react-native';
import { useTheme } from '@montra/core';

export function ElevatorArt({ size = 136 }: { size?: number }) {
  const c = useTheme().colors;
  const k = size / 150;
  const box = (x: number, y: number, w: number, h: number, extra: object) => ({ position: 'absolute' as const, start: x * k, top: y * k, width: w * k, height: h * k, ...extra });
  return (
    <View style={{ width: size, height: size }} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {/* shaft */}
      <View style={box(22, 10, 106, 140, { backgroundColor: c.ink2, borderRadius: 4 * k })} />
      {/* floor display + its light */}
      <View style={box(54, 18, 42, 14, { backgroundColor: c.ink, borderRadius: 3 * k, alignItems: 'center', justifyContent: 'center' })}>
        <View style={{ width: 6 * k, height: 6 * k, borderRadius: 3 * k, backgroundColor: c.signal }} />
      </View>
      {/* warm cabin light */}
      <View style={box(32, 40, 86, 110, { backgroundColor: c.signal, opacity: 0.35 })} />
      {/* doors, slightly open */}
      <View style={box(32, 40, 30, 110, { backgroundColor: c.borderStrong })} />
      <View style={box(88, 40, 30, 110, { backgroundColor: c.borderStrong })} />
      <View style={box(60, 40, 2, 110, { backgroundColor: c.iconFaint })} />
      <View style={box(88, 40, 2, 110, { backgroundColor: c.iconFaint })} />
      {/* call panel */}
      <View style={box(132, 74, 12, 30, { backgroundColor: c.ink2, borderRadius: 6 * k, alignItems: 'center', justifyContent: 'space-evenly' })}>
        <View style={{ width: 6 * k, height: 6 * k, borderRadius: 3 * k, backgroundColor: c.signal }} />
        <View style={{ width: 6 * k, height: 6 * k, borderRadius: 3 * k, backgroundColor: c.tabInactive }} />
      </View>
    </View>
  );
}

