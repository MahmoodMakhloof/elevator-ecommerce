import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon, Text, normalizeDigits, useI18n, useTheme, useFontStyle } from '@montra/core';

/**
 * Number field with − / + buttons. Counts (floors, elevators, quantities) are
 * usually small adjustments, so tapping beats typing on a phone; the field is
 * still editable for big jumps. Arabic-Indic digits are normalized and the
 * value is clamped to [min, max] on blur.
 */
export function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  decimals = 0,
  unit,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  unit?: string;
}) {
  const theme = useTheme();
  const font = useFontStyle();
  const { t } = useI18n();
  const c = theme.colors;
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const clamp = (n: number) => {
    const f = Math.pow(10, decimals);
    return Math.min(max, Math.max(min, Math.round(n * f) / f));
  };
  const commit = (raw: string) => {
    const n = Number(normalizeDigits(raw).replace(',', '.'));
    const next = Number.isFinite(n) && raw.trim() !== '' ? clamp(n) : value;
    setText(String(next));
    if (next !== value) onChange(next);
  };

  const button = (dir: 1 | -1) => {
    const disabled = dir < 0 ? value <= min : value >= max;
    return (
      <Pressable
        onPress={() => onChange(clamp(value + dir * step))}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t(dir > 0 ? 'projects.common.increase' : 'projects.common.decrease', { label })}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.btn,
          { borderColor: c.border, borderRadius: theme.radius.md, backgroundColor: pressed ? c.muted : c.card, opacity: disabled ? 0.4 : 1 },
        ]}
      >
        <Icon name={dir > 0 ? 'add' : 'remove'} size={22} color={c.primary} />
      </Pressable>
    );
  };

  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{label}</Text>
      <View style={[styles.row, { gap: theme.spacing.sm }]}>
        {button(-1)}
        <View style={[styles.field, { borderColor: c.border, borderRadius: theme.radius.md, backgroundColor: c.card }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            onBlur={() => commit(text)}
            onSubmitEditing={() => commit(text)}
            keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
            accessibilityLabel={label}
            style={[styles.input, { color: c.text, fontSize: theme.fontSize.md, includeFontPadding: false }, font('700')]}
          />
          {unit ? <Text variant="caption">{unit}</Text> : null}
        </View>
        {button(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  btn: { width: 48, height: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, height: 48, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, gap: 6 },
  input: { minWidth: 48, textAlign: 'center', writingDirection: 'ltr', paddingVertical: 0 },
});
