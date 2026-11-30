import { Pressable, View } from 'react-native';
import { Icon, Input, useI18n, useTheme } from '@montra/core';

/** Search field with a clear button. The caller decides where it filters (server-side and debounced in the paged trader lists). */
export function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <View style={{ justifyContent: 'center' }}>
      <Input
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        accessibilityLabel={t('trader.common.search')}
        returnKeyType="search"
        autoCorrect={false}
        inputStyle={{ paddingEnd: 44 }}
      />
      {value ? (
        <Pressable
          onPress={() => onChange('')}
          accessibilityRole="button"
          accessibilityLabel={t('trader.common.clearSearch')}
          hitSlop={8}
          style={{ position: 'absolute', end: 4, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close-circle" size={20} color={theme.colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}
