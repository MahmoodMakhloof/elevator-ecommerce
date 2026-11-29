/** Three short steps so a first-time user understands what happens after the photo. */

import { StyleSheet, View } from 'react-native';
import { Icon, SectionHeader, Text, useI18n, useTheme, type IconName } from '@montra/core';

const STEPS: Array<{ key: 'one' | 'two' | 'three'; icon: IconName }> = [
  { key: 'one', icon: 'camera-outline' },
  { key: 'two', icon: 'pricetags-outline' },
  { key: 'three', icon: 'logo-whatsapp' },
];

export function HowItWorks() {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  return (
    <View style={styles.gap}>
      <SectionHeader title={t('home.stepsTitle')} />
      {STEPS.map((s, i) => (
        <View key={s.key} style={styles.step} accessible accessibilityLabel={`${i + 1}. ${t(`home.steps.${s.key}.title`)}. ${t(`home.steps.${s.key}.body`)}`}>
          <View style={[styles.icon, { backgroundColor: c.accent }]}>
            <Icon name={s.icon} size={20} color={c.accentText} />
          </View>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{`${i + 1}. ${t(`home.steps.${s.key}.title`)}`}</Text>
            <Text variant="caption">{t(`home.steps.${s.key}.body`)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
});
