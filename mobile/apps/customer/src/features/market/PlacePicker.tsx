/**
 * Where the part is delivered: country + region + city. Pre-selected
 * (last used country on this device → server geo detection → first served
 * country) but always the customer's choice: an Egyptian working in Riyadh
 * may order for a building in Cairo. When the device's region differs from
 * the chosen country we say so, because the request only reaches traders in
 * the chosen country.
 */

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { getLocales } from 'expo-localization';
import {
  Button,
  CountryPicker,
  Icon,
  Input,
  Loading,
  Modal,
  Text,
  detectCountry,
  localizedName,
  useCountries,
  useI18n,
  useRegions,
  useTheme,
} from '@montra/core';
import { getLastCountry } from './storage';

export interface PlaceValue {
  countryCode: string;
  regionId: string;
  city: string;
}

interface Props {
  value: PlaceValue;
  onChange: (v: PlaceValue) => void;
  /** Pre-select only once the stored draft has loaded (never override it). */
  canPreselect: boolean;
}

function deviceRegion(): string | null {
  try {
    const code = getLocales()[0]?.regionCode;
    return typeof code === 'string' && /^[A-Za-z]{2}$/.test(code) ? code.toUpperCase() : null;
  } catch {
    return null;
  }
}

export function PlacePicker({ value, onChange, canPreselect }: Props) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const countries = useCountries(false);
  const regions = useRegions(value.countryCode || null);
  const [regionOpen, setRegionOpen] = useState(false);
  const [detected, setDetected] = useState<string | null>(deviceRegion());
  const c = theme.colors;

  useEffect(() => {
    const list = countries.data;
    if (!canPreselect || !list?.length || value.countryCode) return;
    let alive = true;
    (async () => {
      const served = (code: string | null | undefined) => !!code && list.some((x) => x.code === code);
      const last = await getLastCountry();
      let pick = served(last) ? last : null;
      if (!pick) {
        const geo = await detectCountry().catch(() => null);
        if (geo?.detected && !detected) setDetected(geo.detected);
        pick = served(geo?.suggested) ? geo!.suggested : list[0].code;
      }
      if (alive && pick) onChange({ countryCode: pick, regionId: '', city: value.city });
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPreselect, countries.data, value.countryCode]);

  // No device region (some Android builds): fall back to the server's guess for the warning.
  useEffect(() => {
    if (detected) return;
    detectCountry()
      .then((g) => g.detected && setDetected(g.detected))
      .catch(() => undefined);
  }, [detected]);

  const selected = countries.data?.find((x) => x.code === value.countryCode) ?? null;
  const region = regions.data?.find((r) => r.id === value.regionId) ?? null;
  const elsewhere = !!selected && !!detected && detected !== selected.code;

  if (countries.loading) return <Loading inline />;
  if (countries.error) {
    return (
      <View style={styles.gap}>
        <Text variant="caption" tone="danger">
          {t('market.new.countriesFailed')}
        </Text>
        <Button label={t('common.retry')} size="sm" variant="outline" icon="refresh" onPress={() => void countries.reload()} />
      </View>
    );
  }

  return (
    <View style={styles.gap}>
      <CountryPicker
        countries={countries.data ?? []}
        value={value.countryCode || null}
        onChange={(code) => onChange({ countryCode: code, regionId: '', city: '' })}
        label={t('common.country')}
      />
      {elsewhere && selected ? (
        <View style={[styles.warning, { backgroundColor: c.warningSoft, borderRadius: theme.radius.md }]} accessibilityLiveRegion="polite">
          <Icon name="location-outline" size={18} color={c.warning} />
          <Text variant="caption" style={[styles.flex, { color: c.warning }]}>
            {t('market.new.elsewhere', { country: localizedName(selected, locale) })}
          </Text>
        </View>
      ) : null}

      {regions.data && regions.data.length > 0 ? (
        <View style={styles.fieldWrap}>
          <Text variant="label">{t('market.new.regionLabel')}</Text>
          <Pressable
            onPress={() => setRegionOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`${t('market.new.regionLabel')}: ${region ? localizedName(region, locale) : t('market.new.regionAny')}`}
            style={({ pressed }) => [
              styles.field,
              { minHeight: theme.touchSize, borderColor: c.border, borderRadius: theme.radius.md, backgroundColor: pressed ? c.muted : c.card },
            ]}
          >
            <Text variant="body" numberOfLines={1} style={styles.flex} tone={region ? 'default' : 'muted'}>
              {region ? localizedName(region, locale) : t('market.new.regionAny')}
            </Text>
            <Icon name="chevron-down" size={16} color={c.textMuted} />
          </Pressable>
        </View>
      ) : null}

      <Input
        label={t('market.new.cityLabel')}
        placeholder={t('market.new.cityPlaceholder')}
        value={value.city}
        maxLength={100}
        onChangeText={(city) => onChange({ ...value, city })}
        returnKeyType="done"
      />

      <Modal visible={regionOpen} onClose={() => setRegionOpen(false)} title={t('market.new.regionLabel')}>
        {[{ id: '', label: t('market.new.regionAny') }, ...(regions.data ?? []).map((r) => ({ id: r.id, label: localizedName(r, locale) }))].map(
          (r) => {
            const active = r.id === value.regionId;
            return (
              <Pressable
                key={r.id || 'any'}
                onPress={() => {
                  onChange({ ...value, regionId: r.id });
                  setRegionOpen(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={r.label}
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.muted }]}
              >
                <Text variant="body" style={styles.flex}>
                  {r.label}
                </Text>
                {active ? <Icon name="checkmark" size={20} color={c.electric} /> : null}
              </Pressable>
            );
          },
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  fieldWrap: { gap: 6 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, paddingHorizontal: 12 },
  flex: { flex: 1 },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 4 },
});
