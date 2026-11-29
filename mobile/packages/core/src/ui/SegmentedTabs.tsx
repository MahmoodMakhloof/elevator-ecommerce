import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { useTheme } from './theme';

export interface SegmentOption<K extends string> {
  key: K;
  label: string;
  /** Count bubble (e.g. new requests). Hidden when 0/undefined. */
  badge?: number;
}

export interface SegmentedTabsProps<K extends string> {
  options: Array<SegmentOption<K>>;
  value: K;
  onChange: (key: K) => void;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedTabs<K extends string>({ options, value, onChange, style }: SegmentedTabsProps<K>) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View
      accessibilityRole="tablist"
      style={[{ flexDirection: 'row', backgroundColor: c.muted, borderRadius: theme.radius.md, padding: 3, gap: 3 }, style]}
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityLabel={o.badge ? `${o.label} (${o.badge})` : o.label}
            accessibilityState={{ selected: active }}
            style={{
              flex: 1,
              minHeight: 40,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              borderRadius: theme.radius.sm,
              backgroundColor: active ? c.card : 'transparent',
            }}
          >
            <Text variant="label" style={{ color: active ? c.text : c.textMuted }} numberOfLines={1}>
              {o.label}
            </Text>
            {o.badge ? (
              <View style={{ minWidth: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.electric, alignItems: 'center' }}>
                <Text variant="small" style={{ color: c.onElectric, fontWeight: '700' }}>
                  {o.badge > 99 ? '99+' : String(o.badge)}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
