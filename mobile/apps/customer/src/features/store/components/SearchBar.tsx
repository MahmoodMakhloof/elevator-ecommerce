/**
 * OWNER: agent "customer-store".
 * Catalogue search field. On the Store tab it is a button that opens the
 * search screen (keyboard only when the user asks); on the search screen it
 * is the live input.
 */

import { forwardRef } from 'react';
import { I18nManager, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon, Text, useI18n, useTheme, useFontStyle } from '@montra/core';

export function SearchLauncher({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="search"
      accessibilityLabel={t('store.search.placeholder')}
      style={({ pressed }) => [
        styles.box,
        { backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderRadius: theme.radius.md, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <Icon name="search" size={20} color={theme.colors.textMuted} />
      <Text variant="body" tone="muted" numberOfLines={1} style={styles.flex}>
        {t('store.search.placeholder')}
      </Text>
    </Pressable>
  );
}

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
