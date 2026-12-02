import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from './theme';

export function Divider({ inset = 0, style }: { inset?: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      accessible={false}
      style={[{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border, marginStart: inset }, style]}
    />
  );
}
