/**
 * 6-box one-time code (A-Otp): one hidden TextInput carries the value (paste,
 * SMS/WhatsApp autofill via `oneTimeCode` / `sms-otp`, Arabic-Indic digits
 * normalised), the boxes only draw it. Boxes are 48×58, radius 12; the active
 * box has the 2 px action border + focus halo. Always left-to-right.
 */

import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { normalizeDigits } from '../format';
import { useFontFamily } from './fonts';
import { Text } from './Text';
import { useTheme } from './theme';

export interface OtpInputProps {
  value: string;
  onChange: (code: string) => void;
  length?: number;
  /** Called once all boxes are filled. */
  onComplete?: (code: string) => void;
  accessibilityLabel: string;
  error?: boolean;
  autoFocus?: boolean;
}

export function OtpInput({ value, onChange, length = 6, onComplete, accessibilityLabel, error, autoFocus = true }: OtpInputProps) {
  const theme = useTheme();
  const c = theme.colors;
  const ref = useRef<TextInput>(null);
  const [focused, setFocused] = useState(autoFocus);
  const fontFamily = useFontFamily()('700');
  const active = Math.min(value.length, length - 1);

  return (
    <Pressable onPress={() => ref.current?.focus()} accessible={false} style={styles.wrap}>
      <View style={styles.row} importantForAccessibility="no-hide-descendants">
        {Array.from({ length }, (_, i) => {
          const on = focused && i === active;
          return (
            <View
              key={i}
              style={[
                styles.box,
                {
                  borderRadius: theme.radius.md,
                  backgroundColor: c.card,
                  borderColor: error ? c.danger : on ? c.action : c.borderStrong,
                  borderWidth: on || error ? 2 : 1.5,
                },
                on ? { shadowColor: c.action, shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 0 } } : null,
              ]}
            >
              <Text tabular style={{ fontSize: 24, fontWeight: '700', color: c.text, lineHeight: 30 }}>
                {value[i] ?? ''}
              </Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(v) => {
          const code = normalizeDigits(v).replace(/\D/g, '').slice(0, length);
          onChange(code);
          if (code.length === length) onComplete?.(code);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        autoFocus={autoFocus}
        caretHidden
        accessibilityLabel={accessibilityLabel}
        style={[StyleSheet.absoluteFill, styles.hidden, fontFamily ? { fontFamily, fontWeight: 'normal' } : null]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center' },
  row: { flexDirection: 'row', direction: 'ltr', gap: 8, justifyContent: 'center' },
  box: { width: 48, height: 58, alignItems: 'center', justifyContent: 'center' },
  // Kept on top (so taps focus it and the OS offers the code), but invisible.
  hidden: { opacity: 0.011, color: 'transparent' },
});
