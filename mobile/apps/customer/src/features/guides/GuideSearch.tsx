/**
 * Search field of the guides hub, on the ink hero. Filtering is local and
 * instant (static content): every keystroke updates the results.
 */

import { I18nManager, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon, useFontStyle, useI18n, useTheme } from '@montra/core';

export function GuideSearch({ value, onChangeText }: { value: string; onChangeText: (v: string) => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const font = useFontStyle();
  return (
    <View style={[styles.box, { backgroundColor: c.card, borderRadius: theme.radius.md }]}>
      <Icon name="search" size={20} color={c.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={t('guides.hub.searchPlaceholder')}
        placeholderTextColor={c.textMuted}
        returnKeyType="search"
        autoCorrect={false}
        accessibilityRole="search"
        accessibilityLabel={t('guides.hub.searchPlaceholder')}
        style={[styles.input, { color: c.text, textAlign: I18nManager.isRTL ? 'right' : 'left', includeFontPadding: false }, font('400')]}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('guides.hub.clear')} style={styles.clear}>
          <Icon name="close-circle" size={20} color={c.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12 },
  input: { flex: 1, fontSize: 16, paddingVertical: 8 },
  clear: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
});
