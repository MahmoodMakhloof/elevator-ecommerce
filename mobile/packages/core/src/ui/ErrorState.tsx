import { StyleSheet, View } from 'react-native';
import { ApiError } from '../api/http';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';
import { errorMessage } from './errors';

export interface ErrorStateProps {
  error?: unknown;
  /** Overrides the message derived from `error`. */
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({ error, message, onRetry }: ErrorStateProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const offline = error instanceof ApiError && (error.isNetworkError || error.isTimeout);
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <Icon name={offline ? 'cloud-offline-outline' : 'alert-circle-outline'} size={44} color={theme.colors.danger} />
      <Text variant="heading" center accessibilityRole="header">
        {t('common.errors.title')}
      </Text>
      <Text variant="caption" center>
        {message ?? errorMessage(error, t)}
      </Text>
      {onRetry ? <Button label={t('common.retry')} onPress={onRetry} variant="outline" icon="refresh" style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  action: { marginTop: 12, minWidth: 160 },
});
