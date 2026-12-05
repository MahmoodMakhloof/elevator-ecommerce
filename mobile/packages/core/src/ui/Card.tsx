import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from './motion';
import { elevation, useTheme } from './theme';

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  /** Required when pressable: what the card opens. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  padded?: boolean;
  /** `ink` = navy hero card (radius 20); `highlight` = 2 px action border (best offer / selected / changed row). */
  tone?: 'default' | 'ink' | 'highlight';
  /**
   * Layout (margins, flex, size, position, transform) goes on the outer shadow layer; everything
   * else (padding, gap, direction, background, border, radius) on the inner clipping layer.
   * A caller `borderColor` / `borderWidth` draws a border (width defaults to 1) and, per the
   * premium rule «shadow OR border», drops the shadow (a borderColor equal to the background
   * is ignored). Prefer `tone="highlight"` for a selected / changed card.
   */
  style?: StyleProp<ViewStyle>;
}

/** Style keys that size/place the card; they belong on the outer (shadow) layer. */
const OUTER_KEYS = new Set<string>([
  'margin', 'marginTop', 'marginBottom', 'marginStart', 'marginEnd', 'marginHorizontal', 'marginVertical',
  'marginLeft', 'marginRight', 'marginBlock', 'marginBlockStart', 'marginBlockEnd', 'marginInline', 'marginInlineStart', 'marginInlineEnd',
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
  'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'aspectRatio',
  'position', 'top', 'bottom', 'start', 'end', 'left', 'right', 'inset', 'zIndex',
  'transform', 'opacity', 'display',
]);

function split(style: StyleProp<ViewStyle>): { outer: ViewStyle; inner: ViewStyle } {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const key of Object.keys(flat)) {
    if (flat[key] === undefined) continue;
    (OUTER_KEYS.has(key) ? outer : inner)[key] = flat[key];
  }
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

/**
 * Premium surface (docs/DESIGN_PREMIUM.md ق٢): white on `shadow-1`, no border, radius 16,
 * padding 16. `ink` is the hero (radius 20, padding 20, no shadow). In dark mode a shadow
 * does not read on the navy canvas, so cards carry a hairline border instead.
 *
 * Two layers: the outer one carries the shadow and must not clip (iOS draws the shadow
 * outside the view); the inner one clips the content (images, pressed fill) to the radius.
 */
export function Card({ children, onPress, accessibilityLabel, accessibilityHint, padded = true, tone = 'default', style }: CardProps) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const c = theme.colors;
  const { outer: callerOuter, inner: callerInner } = split(style);

  const radius = typeof callerInner.borderRadius === 'number' ? callerInner.borderRadius : tone === 'ink' ? theme.radius.xl : theme.radius.lg;
  const background = (callerInner.backgroundColor as string | undefined) ?? (tone === 'ink' ? c.ink : c.card);
  // v1 callers set borderColor = backgroundColor to hide the old default border: not a border request.
  const callerBorder =
    callerInner.borderWidth !== undefined ||
    (callerInner.borderColor !== undefined && callerInner.borderColor !== callerInner.backgroundColor);

  let borderWidth = 0;
  let borderColor: ViewStyle['borderColor'] = 'transparent';
  if (tone === 'highlight') {
    borderWidth = 2;
    borderColor = c.action;
  } else if (callerBorder) {
    borderWidth = callerInner.borderWidth ?? 1;
    borderColor = callerInner.borderColor ?? c.border;
  } else if (theme.dark) {
    borderWidth = StyleSheet.hairlineWidth;
    borderColor = tone === 'ink' ? c.inkRing : c.border;
  }
  // «Shadow OR border»: light-mode default cards only; ink sits flat, highlight is its border.
  const shadow = !theme.dark && tone === 'default' && !callerBorder ? elevation(1) : null;

  const outerBase: ViewStyle = { borderRadius: radius, backgroundColor: background, ...shadow };
  const innerBase: ViewStyle = {
    flexGrow: 1,
    borderRadius: radius,
    overflow: 'hidden',
    backgroundColor: background,
    padding: padded ? (tone === 'ink' ? theme.spacing.lg + 4 : theme.spacing.lg) : 0,
  };
  const innerStyle = (pressed: boolean): StyleProp<ViewStyle> => [
    innerBase,
    callerInner,
    { borderRadius: radius, borderWidth, borderColor },
    pressed && tone !== 'ink' && { backgroundColor: c.background },
  ];

  if (!onPress) {
    return (
      <View style={[outerBase, callerOuter]}>
        <View style={innerStyle(false)}>{children}</View>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        outerBase,
        callerOuter,
        pressed && (reduce ? { opacity: 0.9 } : { transform: [{ scale: 0.985 }] }),
      ]}
    >
      {({ pressed }) => <View style={innerStyle(pressed)}>{children}</View>}
    </Pressable>
  );
}
