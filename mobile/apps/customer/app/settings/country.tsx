/**
 * OWNER: agent "customer-market" — Default delivery country picker.
 * Stored on the device (the same key the request form remembers), because
 * the API has no "default delivery country" field; the form still lets the
 * user change it per request.
 */

import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  ErrorState,
  Icon,
  Loading,
  Screen,
  Text,
  flag,
  localizedName,
  toast,
  useCountries,
  useI18n,
  useTheme,
  type Country,
} from '@montra/core';
import { getLastCountry, setLastCountry } from '../../src/features/market/storage';

export default function SettingsCountryScreen() {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { data, error, loading, reload } = useCountries(false);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    void getLastCountry().then(setCurrent);
  }, []);

  const choose = async (code: string) => {
    setCurrent(code);
    await setLastCountry(code);
    toast.success(t('account.country.saved'));
    if (router.canGoBack()) router.back();
  };

  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: t('account.screens.country') }} />
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} message={t('account.country.failed')} onRetry={() => void reload()} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(c: Country) => c.code}
          ListHeaderComponent={
            <Text variant="caption" style={{ padding: theme.spacing.lg }}>
              {t('account.country.hint')}
            </Text>
          }
          ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: theme.colors.border }]} />}
          renderItem={({ item }: { item: Country }) => {
            const active = item.code === current;
            const name = localizedName(item, locale);
            return (
              <Pressable
                onPress={() => void choose(item.code)}
                accessibilityRole="radio"
                accessibilityLabel={name}
                accessibilityState={{ checked: active }}
                style={({ pressed }) => [
                  styles.row,
                  { paddingHorizontal: theme.spacing.lg, backgroundColor: pressed ? theme.colors.muted : theme.colors.card },
                ]}
              >
                <Text variant="body" style={styles.flex}>{`${flag(item.code)}  ${name}`}</Text>
                {active ? <Icon name="checkmark-circle" size={22} color={theme.colors.electric} /> : null}
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  flex: { flex: 1 },
  sep: { height: StyleSheet.hairlineWidth },
});
