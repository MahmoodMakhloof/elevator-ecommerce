import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import type { Country } from '../api/geo';
import { localizedName } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { Input } from './Input';
import { Modal } from './Modal';
import { Text } from './Text';
import { useTheme } from './theme';

export interface CountryPickerProps {
  countries: Country[];
  value: string | null;
  onChange: (code: string) => void;
  /**
   * 'dial': compact "+20" for phone fields; 'name': full country name;
   * 'code': "EG +20" without the flag emoji, drawn flush inside a phone field (v2 A-Phone).
   */
  mode?: 'dial' | 'name' | 'code';
  label?: string;
  disabled?: boolean;
}

export function CountryPicker({ countries, value, onChange, mode = 'name', label, disabled }: CountryPickerProps) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = countries.find((c) => c.code === value) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\+/, '');
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.nameAr.includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.code.toLowerCase() === q ||
        c.dialCode.startsWith(q),
    );
  }, [countries, query]);

  const display = selected
    ? mode === 'code'
      ? `${selected.code} +${selected.dialCode}`
      : mode === 'dial'
      ? `+${selected.dialCode}`
      : localizedName(selected, locale)
    : t('common.selectCountry');

  const a11y =
    (mode === 'dial' || mode === 'code') && selected
      ? t('common.auth.countryCodeA11y', { dial: selected.dialCode })
      : `${label ?? t('common.country')}: ${selected ? localizedName(selected, locale) : t('common.selectCountry')}`;

  return (
    <View style={mode === 'name' ? styles.nameWrap : mode === 'code' ? styles.codeWrap : undefined}>
      {label && mode === 'name' ? <Text variant="label">{label}</Text> : null}
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        style={({ pressed }) => [
          styles.field,
          mode === 'code' && styles.embedded,
          mode === 'code' && { backgroundColor: pressed ? theme.colors.border : theme.colors.background, borderColor: theme.colors.border },
          mode !== 'code' && {
            minHeight: theme.touchSize,
            borderColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.muted : theme.colors.card,
            borderRadius: theme.radius.md,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        <Text
          variant={mode === 'code' ? 'label' : 'body'}
          numberOfLines={1}
          tabular={mode === 'code'}
          style={mode === 'name' ? styles.flex : mode === 'code' ? styles.ltr : undefined}
        >
          {display}
        </Text>
        <Icon name="chevron-down" size={16} color={theme.colors.textMuted} />
      </Pressable>

      <Modal visible={open} onClose={() => setOpen(false)} title={label ?? t('common.selectCountry')} scroll={false}>
        <Input value={query} onChangeText={setQuery} placeholder={t('common.searchPlaceholder')} autoCorrect={false} accessibilityLabel={t('common.search')} />
        <FlatList
          data={filtered}
          keyExtractor={(c) => c.code}
          keyboardShouldPersistTaps="handled"
          style={styles.list}
          renderItem={({ item }) => {
            const active = item.code === value;
            const name = localizedName(item, locale);
            return (
              <Pressable
                onPress={() => {
                  onChange(item.code);
                  setOpen(false);
                  setQuery('');
                }}
                accessibilityRole="button"
                accessibilityLabel={`${name} +${item.dialCode}`}
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.colors.muted }]}
              >
                <Text variant="body" style={styles.flex} numberOfLines={1}>
                  {name}
                </Text>
                <Text variant="caption" style={styles.dial}>{`+${item.dialCode}`}</Text>
                {active ? <Icon name="checkmark" size={18} color={theme.colors.electric} /> : null}
              </Pressable>
            );
          }}
        />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  nameWrap: { gap: 6 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, paddingHorizontal: 12 },
  flex: { flex: 1 },
  list: { maxHeight: 420 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 4 },
  dial: { writingDirection: 'ltr' },
  ltr: { writingDirection: 'ltr' },
  // Flush inside the phone field: full height, sunken, one divider on the number's side.
  // Wrapper in code mode: fills the phone field's height so the prefix is centred, not top-aligned (M-03).
  codeWrap: { alignSelf: 'stretch' },
  embedded: { alignSelf: 'stretch', flex: 1, justifyContent: 'center', borderWidth: 0, borderEndWidth: 1, paddingHorizontal: 12, borderRadius: 0 },
});
