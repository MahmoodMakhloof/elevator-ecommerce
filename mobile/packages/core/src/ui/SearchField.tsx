import { forwardRef } from 'react';
import { I18nManager, Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Icon } from './Icon';
import { useFontFamily } from './fonts';
import { useTheme } from './theme';

export interface SearchFieldProps extends Omit<TextInputProps, 'style'> {
  value: string;
  onChangeText: (v: string) => void;
  /** Accessibility label of the clear (×) button; the button shows only while there is text. */
  clearLabel?: string;
  /** Force left-to-right typing (codes, part numbers). */
  ltr?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

const FIELD_HEIGHT = 48;
const FONT_SIZE = 16;
/** Tajawal needs ≥ 1.5 for its marks; the field is centred inside a fixed height so nothing is cut. */
const LINE_HEIGHT = 24;

/**
 * Search box (icon · text · clear) used by the guides, fault codes and store.
 *
 * Android-safe text metrics. Tajawal's win ascent is large and `includeFontPadding: false`
 * removes the padding that used to make room for it, so a TextInput left to size itself
 * (no line height, vertical padding 8) cuts the tops of Arabic letters, placeholder
 * included. Here the input has an explicit height and line height, no vertical padding,
 * `textAlignVertical: 'center'` and `includeFontPadding: false`, so text and placeholder are
 * centred and whole. Alignment follows the layout direction explicitly (Android does not
 * always follow forceRTL on its own).
 */
export const SearchField = forwardRef<TextInput, SearchFieldProps>(function SearchField(
  { value, onChangeText, clearLabel, ltr, containerStyle, accessibilityLabel, placeholder, ...rest },
  ref,
) {
  const theme = useTheme();
  const c = theme.colors;
  const family = useFontFamily()('400');
  const rtl = I18nManager.isRTL && !ltr;
  return (
    <View style={[styles.box, { backgroundColor: c.card, borderRadius: theme.radius.md }, containerStyle]}>
      <Icon name="search" size={20} color={c.textMuted} />
      <TextInput
        ref={ref}
        {...rest}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.textMuted}
        returnKeyType="search"
        autoCorrect={false}
        accessibilityRole="search"
        accessibilityLabel={accessibilityLabel ?? placeholder}
        style={[
          styles.input,
          {
            color: c.text,
            textAlign: rtl ? 'right' : 'left',
            writingDirection: ltr ? 'ltr' : rtl ? 'rtl' : 'ltr',
            ...(family ? { fontFamily: family, fontWeight: 'normal' as const } : null),
          },
        ]}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={clearLabel} style={styles.clear}>
          <Icon name="close-circle" size={20} color={c.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, height: FIELD_HEIGHT, paddingHorizontal: 12 },
  input: {
    flex: 1,
    height: FIELD_HEIGHT,
    fontSize: FONT_SIZE,
    lineHeight: LINE_HEIGHT,
    paddingVertical: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  clear: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
});
