import type { ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useRise } from './motion';

/** Entry «rise» wrapper (index = stagger slot). Appears instantly with «reduce motion». */
export function Rise({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const rise = useRise(index);
  return <Animated.View style={[rise, style]}>{children}</Animated.View>;
}
