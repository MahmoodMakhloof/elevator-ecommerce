import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Chip, Text, flag, localizedName, useI18n, useTheme, type Country } from '@montra/core';
import { SearchBar } from '../shared/SearchBar';
import { matchesQuery } from '../shared/format';

/** Export countries as toggle chips (home country is always served, so it is shown apart). */
export function CountryChecklist({
  countries,
  home,
  selected,
  onToggle,
}: {
  countries: Country[];
  home: string | null;
  selected: Set<string>;
  onToggle: (code: string) => void;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const homeCountry = countries.find((c) => c.code === home);
  const others = useMemo(
    () =>
      countries
        .filter((c) => c.code !== home)
        .filter((c) => matchesQuery(query, c.nameAr, c.nameEn, c.code))
        // Selected first so the trader sees their current reach without scrolling.
        .sort((a, b) => Number(selected.has(b.code)) - Number(selected.has(a.code))),
    [countries, home, query, selected],
  );

  return (
    <View style={{ gap: theme.spacing.md }}>
      {homeCountry ? (
        <Text variant="label">{t('trader.settings.homeCountry', { country: `${flag(homeCountry.code)} ${localizedName(homeCountry, locale)}` })}</Text>
      ) : null}
      {countries.length > 8 ? <SearchBar value={query} onChange={setQuery} placeholder={t('trader.settings.searchCountries')} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        {others.map((c) => (
          <Chip key={c.code} label={`${flag(c.code)} ${localizedName(c, locale)}`} selected={selected.has(c.code)} onPress={() => onToggle(c.code)} />
        ))}
      </View>
    </View>
  );
}
