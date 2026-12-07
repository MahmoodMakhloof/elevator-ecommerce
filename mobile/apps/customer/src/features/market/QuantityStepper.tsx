/** − / + quantity control: no keyboard for the common 1–5 case, still typeable for 40 pulleys. */

import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon, Text, normalizeDigits, useI18n, useTheme, useFontStyle } from '@montra/core';

interface Props {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
}

export function QuantityStepper({ value, onChange, min = 1, max = 10000 }: Props) {
  const theme = useTheme();
  const font = useFontStyle();
  const { t } = useI18n();
  const c = theme.colors;
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));

  const btn = (icon: 'remove' | 'add', label: string, next: number, disabled: boolean) => (
    <Pressable
      onPress={() => onChange(clamp(next))}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.btn,
        { borderColor: c.border, borderRadius: theme.radius.md, backgroundColor: pressed ? c.muted : c.card, opacity: disabled ? 0.4 : 1 },
      ]}
    >
      <Icon name={icon} size={22} color={c.primary} />
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      <Text variant="label">{t('market.new.quantityLabel')}</Text>
      <View style={styles.row}>
        {btn('remove', t('market.new.decrease'), value - 1, value <= min)}
        <TextInput
          value={String(value)}
          onChangeText={(s: string) => {
            const n = Number(normalizeDigits(s).replace(/[^0-9]/g, ''));
            onChange(Number.isFinite(n) && n > 0 ? clamp(n) : min);
          }}
          keyboardType="number-pad"
          selectTextOnFocus
          accessibilityLabel={t('market.new.quantityLabel')}
          style={[
            styles.input,
            { color: c.text, borderColor: c.border, borderRadius: theme.radius.md, backgroundColor: c.card, fontSize: theme.fontSize.lg, includeFontPadding: false },
            font('700'),
          ]}
        />
        {btn('add', t('market.new.increase'), value + 1, value >= max)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: { width: 48, height: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { width: 72, height: 48, borderWidth: 1, textAlign: 'center', fontWeight: '700', writingDirection: 'ltr' },
});
