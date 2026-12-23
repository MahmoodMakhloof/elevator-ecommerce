/**
 * OWNER: agent "customer-store".
 * The live search field of the search screen. Elsewhere the search is a button
 * that opens that screen (HomeSearch), so the keyboard shows only when asked for.
 */

import { forwardRef } from 'react';
import { I18nManager, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon, useI18n, useTheme, useFontStyle } from '@montra/core';

export interface SearchInputProps {
  value: string;
  onChangeText: (v: string) => void;
  onSubmit: () => void;
  autoFocus?: boolean;
}

export const SearchInput = forwardRef<TextInput, SearchInputProps>(function SearchInput({ value, onChangeText, onSubmit, autoFocus }, ref) {
  const { t } = useI18n();
  const theme = useTheme();
  const font = useFontStyle();
  return (
    <View style={[styles.box, { backgroundColor: theme.colors.card, borderColor: theme.colors.electric, borderRadius: theme.radius.md }]}>
      <Icon name="search" size={20} color={theme.colors.textMuted} />
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholder={t('store.search.placeholder')}
        placeholderTextColor={theme.colors.textMuted}
        returnKeyType="search"
        autoFocus={autoFocus}
        autoCorrect={false}
        accessibilityLabel={t('store.search.placeholder')}
        style={[styles.flex, styles.input, { color: theme.colors.text, textAlign: I18nManager.isRTL ? 'right' : 'left', includeFontPadding: false }, font('400')]}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('store.search.clear')}>
          <Icon name="close-circle" size={20} color={theme.colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderWidth: 1 },
  flex: { flex: 1 },
  // Explicit height/line height, no vertical padding: Tajawal's tops are cut on Android otherwise (see core SearchField).
  input: { fontSize: 16, lineHeight: 24, height: 48, paddingVertical: 0, textAlignVertical: 'center' },
});
