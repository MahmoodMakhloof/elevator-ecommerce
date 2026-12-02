import { StyleSheet, View } from 'react-native';
import { Chip, Text, useTheme } from '@montra/core';

export interface Choice<K extends string> {
  key: K;
  label: string;
}

/**
 * A labelled single-choice chip group — the "minimal typing" replacement for
 * dropdowns. `allowNone` lets an optional field be cleared by tapping again.
 */
export function ChoiceChips<K extends string>({
  label,
  options,
  value,
  onChange,
  allowNone = false,
}: {
  label?: string;
  options: Array<Choice<K>>;
  value: K | undefined;
  onChange: (key: K | undefined) => void;
  allowNone?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {label ? <Text variant="label">{label}</Text> : null}
      <View style={[styles.wrap, { gap: theme.spacing.sm }]} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => (
          <Chip
            key={o.key}
            label={o.label}
            selected={value === o.key}
            onPress={() => onChange(allowNone && value === o.key ? undefined : o.key)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: 'row', flexWrap: 'wrap' } });
