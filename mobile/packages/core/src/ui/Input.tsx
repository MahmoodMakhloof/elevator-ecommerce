import { forwardRef, useState } from 'react';
import { I18nManager, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useFontFamily } from './fonts';
import { Text } from './Text';
import { useTheme } from './theme';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  /** Shown under the field in red; also marks the field invalid for screen readers. */
  error?: string | null;
  hint?: string;
  multiline?: boolean;
  /** Force left-to-right (phone numbers, codes, prices, emails). */
  ltr?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: TextInputProps['style'];
}

/**
 * Text field with label / hint / error. Alignment is set explicitly from the
 * layout direction because Android's TextInput does not always follow
 * forceRTL on its own.
 */
export const Input = forwardRef<TextInput, InputProps>(function Input(
  { label, error, hint, multiline, ltr, containerStyle, inputStyle, onFocus, onBlur, accessibilityLabel, ...rest },
  ref,
) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const c = theme.colors;
  const alignRight = !ltr && I18nManager.isRTL;
  const familyFor = useFontFamily();
  const family = familyFor('400');

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text variant="label" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <TextInput
        ref={ref}
        {...rest}
        multiline={multiline}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={c.textFaint}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            color: c.text,
            backgroundColor: c.card,
            // v2: 1.5 px #C9D1DE, action blue when focused, radius 10, 15 px text.
            borderColor: error ? c.danger : focused ? c.action : c.borderStrong,
            borderRadius: theme.radius.md,
            fontSize: theme.fontSize.base,
            // Tajawal by family (Android ignores fontWeight on custom fonts); no font
            // padding so the text and placeholder sit centred, marks kept by the
            // field's own height / the multiline line height.
            ...(family ? { fontFamily: family, fontWeight: 'normal' as const } : null),
            includeFontPadding: false,
            ...(multiline ? { lineHeight: Math.round(theme.fontSize.base * 1.6) } : null),
            minHeight: multiline ? 96 : theme.touchSize,
            textAlign: alignRight ? 'right' : 'left',
            writingDirection: ltr ? 'ltr' : alignRight ? 'rtl' : 'ltr',
            textAlignVertical: multiline ? 'top' : 'center',
          },
          inputStyle,
        ]}
      />
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption">{hint}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { gap: 6 },
  label: { fontSize: 13 },
  input: { borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 10 },
});
