/**
 * زر النداء — the raised centre tab «اطلب» (doc «مكونات مميّزة» 2): a 50 px
 * action-blue circle lifted 24 px above the bar, with a 4 px ring in the bar's
 * colour and a soft blue shadow; the label sits under it like the other tabs.
 * Use as `tabBarButton` of the middle tab; it opens «ماذا تحتاج؟» instead of a tab.
 */

import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { useReducedMotion } from './motion';
import { Text } from './Text';
import { useTheme } from './theme';

export interface CallTabButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

const SIZE = 50;
const LIFT = 24;
const RING = 4;

export function CallTabButton({ label, onPress, icon = 'add', accessibilityHint, style }: CallTabButtonProps) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      style={[styles.slot, style]}
      testID="call-tab"
    >
      {({ pressed }: { pressed: boolean }) => (
        <>
          <View
            style={[
              styles.circle,
              {
                backgroundColor: c.action,
                borderColor: c.card,
                transform: pressed && !reduce ? [{ scale: theme.motion.pressScale }] : undefined,
                opacity: pressed && reduce ? 0.85 : 1,
              },
              Platform.OS === 'ios'
                ? { shadowColor: c.action, shadowOpacity: 0.35, shadowRadius: 7, shadowOffset: { width: 0, height: 4 } }
                : { elevation: 6 },
            ]}
          >
            <Icon name={icon} size={26} color={c.onAction} />
          </View>
          <Text style={[styles.label, { color: c.tabInactive }]} numberOfLines={1}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', minHeight: 48 },
  circle: {
    width: SIZE + RING * 2,
    height: SIZE + RING * 2,
    borderRadius: (SIZE + RING * 2) / 2,
    borderWidth: RING,
    marginTop: -LIFT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 11, fontWeight: '500', marginTop: 2 },
});
