import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
  durationMs: number;
}

interface ToastState {
  current: ToastItem | null;
  show: (message: string, type?: ToastType, durationMs?: number) => void;
  hide: () => void;
}

let nextId = 1;

/** One toast at a time: on a small screen a stack just hides content. */
export const useToastStore = create<ToastState>()((set) => ({
  current: null,
  show: (message, type = 'info', durationMs = 3000) => set({ current: { id: nextId++, message, type, durationMs } }),
  hide: () => set({ current: null }),
}));

/** Callable from anywhere (handlers, API helpers): toast.success(t('…')). */
export const toast = {
  show: (message: string, type: ToastType = 'info', durationMs?: number) => useToastStore.getState().show(message, type, durationMs),
  success: (message: string) => useToastStore.getState().show(message, 'success'),
  error: (message: string) => useToastStore.getState().show(message, 'error', 4500),
  info: (message: string) => useToastStore.getState().show(message, 'info'),
  hide: () => useToastStore.getState().hide(),
};

const ICONS: Record<ToastType, IconName> = {
  success: 'checkmark-circle',
  error: 'alert-circle',
  info: 'information-circle',
};

export interface ToastHostProps {
  /** Lift above a tab bar. */
  bottomOffset?: number;
}

/** Render once near the root (after the navigator). */
export function ToastHost({ bottomOffset = 64 }: ToastHostProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const current = useToastStore((s) => s.current);
  const hide = useToastStore((s) => s.hide);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!current) return;
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => hide());
    }, current.durationMs);
    return () => clearTimeout(timer);
  }, [current, hide, opacity]);

  if (!current) return null;
  const c = theme.colors;
  // v2: navy toast; status glyphs in tints that read on ink (light tints in light mode, bright hues in dark).
  const color =
    current.type === 'success' ? (theme.dark ? c.success : c.successSoft) : current.type === 'error' ? (theme.dark ? c.danger : c.dangerSoft) : c.onInkMuted;

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.host]}>
      <Animated.View style={{ opacity, marginBottom: insets.bottom + bottomOffset, alignSelf: 'stretch' }}>
        <Pressable
          onPress={hide}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          style={[styles.toast, { backgroundColor: c.ink, borderRadius: theme.radius.lg }]}
        >
          <Icon name={ICONS[current.type]} size={20} color={color} />
          <Text variant="body" style={[styles.message, { color: c.onInk }]}>
            {current.message}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { justifyContent: 'flex-end', paddingHorizontal: 16 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  message: { flex: 1 },
});
