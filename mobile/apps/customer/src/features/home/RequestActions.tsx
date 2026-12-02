/**
 * The home screen's reason to exist: one huge "snap and request" button
 * (thumb-sized, top of the screen) plus gallery and voice shortcuts. Each
 * opens the request form directly in that input mode.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, useI18n, useTheme, type IconName } from '@montra/core';

type Mode = 'camera' | 'gallery' | 'voice';

function open(mode?: Mode) {
  router.push(mode ? { pathname: '/request/new', params: { mode } } : '/request/new');
}

export function RequestActions() {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;

  const secondary = (icon: IconName, label: string, mode: Mode) => (
    <Pressable
      onPress={() => open(mode)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.secondary,
        { borderColor: c.border, borderRadius: theme.radius.lg, backgroundColor: pressed ? c.muted : c.card },
      ]}
    >
      <Icon name={icon} size={24} color={c.primary} />
      <Text variant="label" center numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.gap}>
      <Pressable
        onPress={() => open('camera')}
        accessibilityRole="button"
        accessibilityLabel={t('home.camera')}
        accessibilityHint={t('home.cameraHint')}
        style={({ pressed }) => [styles.primary, { backgroundColor: c.electric, borderRadius: theme.radius.lg * 2, opacity: pressed ? 0.9 : 1 }]}
      >
        <View style={[styles.cameraCircle, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
          <Icon name="camera" size={40} color={c.onElectric} />
        </View>
        <Text variant="title" style={{ color: c.onElectric }} center>
          {t('home.camera')}
        </Text>
        <Text variant="caption" style={{ color: c.onElectric, opacity: 0.9 }} center>
          {t('home.cameraHint')}
        </Text>
      </Pressable>
      <View style={styles.row}>
        {secondary('images-outline', t('home.gallery'), 'gallery')}
        {secondary('mic-outline', t('home.voice'), 'voice')}
      </View>
      <Pressable onPress={() => open()} accessibilityRole="button" accessibilityLabel={t('home.write')} style={styles.write}>
        <Icon name="create-outline" size={18} color={c.primary} />
        <Text variant="label" tone="primary">
          {t('home.write')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  primary: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 16, minHeight: 180 },
  cameraCircle: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 12 },
  secondary: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, minHeight: 84, padding: 10 },
  write: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48 },
});
