/**
 * «أدوات مجانية» on the customer Home (web v12 ToolsSection parity): the price
 * calculator, the spec → bill of materials tool, the fault codes and the
 * maintenance guides, one tap each, before any request.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Icon, Text, useI18n, useTheme, type IconName } from '@montra/core';
import { SectionTitle } from './HomeParts';

type ToolKey = 'calculator' | 'bom' | 'faults' | 'guides';
const TOOLS: Array<{ key: ToolKey; href: Href; icon: IconName }> = [
  { key: 'calculator', href: '/project/calculator', icon: 'calculator-outline' },
  { key: 'bom', href: '/project/tool', icon: 'list-outline' },
  { key: 'faults', href: '/fault-codes', icon: 'hardware-chip-outline' },
  { key: 'guides', href: '/guides', icon: 'book-outline' },
];

export function HomeTools() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={styles.block}>
      <SectionTitle title={t('roleHome.customer.tools.title')} />
      <View style={styles.grid}>
        {TOOLS.map((tool) => {
          const label = t(`roleHome.customer.tools.${tool.key}`);
          return (
            <Pressable
              key={tool.key}
              onPress={() => router.push(tool.href)}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? c.background : c.card, borderColor: c.border, borderRadius: theme.radius.md },
              ]}
            >
              <Icon name={tool.icon} size={20} color={c.actionText} />
              <Text variant="label" numberOfLines={2} style={styles.flex}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingHorizontal: 12, borderWidth: 1 },
});
