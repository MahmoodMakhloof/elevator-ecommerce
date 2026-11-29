import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Text } from './Text';
import { useTheme } from './theme';

export interface LoadingProps {
  label?: string;
  /** Inline spinner instead of filling the screen. */
  inline?: boolean;
}

export function Loading({ label, inline = false }: LoadingProps) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <View
      style={inline ? styles.inline : styles.full}
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t('common.a11y.loading')}
    >
      <ActivityIndicator size={inline ? 'small' : 'large'} color={theme.colors.electric} />
      {label ? <Text variant="caption">{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 },
});
