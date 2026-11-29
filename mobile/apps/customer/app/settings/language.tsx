/**
 * OWNER: agent "customer-market" — Language picker (uses useI18n().setLocale; restarts on direction change).
 * A switch between Arabic (RTL) and English (LTR) restarts the app, so we
 * confirm first instead of surprising the user.
 */

import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { Card, Divider, Icon, Loading, Screen, Text, useI18n, useTheme, type Locale } from '@montra/core';

export default function SettingsLanguageScreen() {
  const theme = useTheme();
  const { t, locale, locales, dir, setLocale } = useI18n();
  const [busy, setBusy] = useState<Locale | null>(null);

  const apply = async (code: Locale) => {
    setBusy(code);
    try {
      await setLocale(code);
    } finally {
      setBusy(null);
    }
  };

  const choose = (code: Locale, codeDir: string) => {
    if (code === locale || busy) return;
    if (codeDir !== dir) {
      Alert.alert(t('common.language'), t('account.language.restart'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.confirm'), onPress: () => void apply(code) },
      ]);
      return;
    }
    void apply(code);
  };

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('account.screens.language') }} />
      <Text variant="caption">{t('account.language.hint')}</Text>
      <Card padded={false}>
        {locales.map((l, i) => {
          const active = l.code === locale;
          return (
            <View key={l.code}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => choose(l.code, l.dir)}
                accessibilityRole="radio"
                accessibilityLabel={l.name}
                accessibilityState={{ checked: active, busy: busy === l.code }}
                style={({ pressed }) => [styles.row, { paddingHorizontal: theme.spacing.lg }, pressed && { backgroundColor: theme.colors.muted }]}
              >
                {/* Each language's name is written in its own direction. */}
                <Text variant="bodyStrong" style={[styles.flex, { writingDirection: l.dir }]}>
                  {l.name}
                </Text>
                {busy === l.code ? <Loading inline /> : active ? <Icon name="checkmark-circle" size={22} color={theme.colors.electric} /> : null}
              </Pressable>
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  flex: { flex: 1 },
});
