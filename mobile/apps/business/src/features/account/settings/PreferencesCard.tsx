/**
 * Device preferences, as the trader portal's Settings › Preferences tab:
 * language (server-side via core setLocale), appearance (light / dark /
 * system, core appearance.ts) and the notification sound (soundPreference.ts).
 */

import { StyleSheet, Switch, View } from 'react-native';
import { Card, Chip, SectionHeader, SegmentedTabs, Text, THEME_PREFERENCES, useI18n, useTheme, useThemePreference } from '@montra/core';
import { useSoundPreference } from './soundPreference';

export function PreferencesCard() {
  const { t, locale, locales, setLocale } = useI18n();
  const theme = useTheme();
  const [appearance, setAppearance] = useThemePreference();
  const soundOn = useSoundPreference((s) => s.enabled);
  const setSound = useSoundPreference((s) => s.setEnabled);

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('shared.settings.preferencesTitle')} />

      <View style={styles.block}>
        <Text variant="label">{t('shared.settings.language')}</Text>
        <Text variant="caption">{t('shared.settings.languageHint')}</Text>
        <View style={styles.chips}>
          {locales.map((l) => (
            <Chip
              key={l.code}
              label={l.name}
              selected={l.code === locale}
              onPress={() => {
                if (l.code !== locale) void setLocale(l.code);
              }}
            />
          ))}
        </View>
      </View>

      <View style={[styles.block, styles.divided, { borderTopColor: theme.colors.divider }]}>
        <Text variant="label">{t('shared.settings.appearance')}</Text>
        <Text variant="caption">{t('shared.settings.appearanceHint')}</Text>
        <SegmentedTabs
          options={THEME_PREFERENCES.map((key) => ({ key, label: t(`shared.settings.appearanceOptions.${key}`) }))}
          value={appearance}
          onChange={setAppearance}
        />
      </View>

      <View style={[styles.row, styles.divided, { borderTopColor: theme.colors.divider }]}>
        <View style={styles.flex}>
          <Text variant="label">{t('shared.settings.notificationSound')}</Text>
          <Text variant="caption">{t('shared.settings.notificationSoundHint')}</Text>
        </View>
        <Switch
          value={soundOn}
          onValueChange={setSound}
          accessibilityRole="switch"
          accessibilityLabel={t('shared.settings.notificationSound')}
          accessibilityState={{ checked: soundOn }}
          trackColor={{ false: theme.colors.muted, true: theme.colors.electric }}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  block: { gap: 8 },
  divided: { borderTopWidth: 1, paddingTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  flex: { flex: 1, minWidth: 0 },
});
