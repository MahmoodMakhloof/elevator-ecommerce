/** Underlined tabs in one row that scrolls: a lesson has six, too many for equal segments on a phone. */
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';

export interface GuideTab<K extends string> {
  key: K;
  label: string;
}

export function GuideTabs<K extends string>({ tabs, value, onChange }: { tabs: GuideTab<K>[]; value: K; onChange: (key: K) => void }) {
  const c = useTheme().colors;
  return (
    <View style={[styles.bar, { backgroundColor: c.card, borderBottomColor: c.border }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="tablist">
        {tabs.map((x) => {
          const on = x.key === value;
          return (
            <Pressable
              key={x.key}
              onPress={() => onChange(x.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={x.label}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text variant="label" style={{ color: on ? c.actionText : c.textMuted, fontWeight: on ? '700' : '500' }}>
                {x.label}
              </Text>
              <View style={[styles.line, { backgroundColor: on ? c.action : 'transparent' }]} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { paddingHorizontal: 6 },
  tab: { minHeight: 48, paddingHorizontal: 11, justifyContent: 'center' },
  line: { position: 'absolute', bottom: 0, start: 11, end: 11, height: 3, borderRadius: 2 },
});
