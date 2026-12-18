import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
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
  /** Where «تسجيل الدخول» goes for an expired/missing session (401). Defaults to the app's `(auth)/sign-in`. */
  signInHref?: Href;
}

export function ErrorState({ error, message, onRetry, signInHref = '/(auth)/sign-in' as Href }: ErrorStateProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const offline = error instanceof ApiError && (error.isNetworkError || error.isTimeout);
  const denied = error instanceof ApiError && error.status === 403;
  const expired = error instanceof ApiError && error.status === 401;
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      {/* v2: soft tinted tile (offline = signal-soft, errors = danger-soft), radius 14. */}
      <View style={[styles.iconWrap, { borderRadius: theme.radius.xl, backgroundColor: offline ? theme.colors.signalSoft : theme.colors.dangerSoft }]}>
        <Icon
          name={offline ? 'cloud-offline-outline' : denied ? 'lock-closed-outline' : 'alert-circle-outline'}
          size={34}
          color={offline ? theme.colors.signalSoftText : theme.colors.danger}
        />
      </View>
      <Text variant="subheading" center accessibilityRole="header" style={{ fontSize: 17 }}>
        {offline ? t('common.states.offlineTitle') : denied ? t('common.states.noPermissionTitle') : t('common.errors.title')}
      </Text>
      <Text variant="caption" center>
        {message ?? (offline ? t('common.states.offlineBody') : errorMessage(error, t))}
      </Text>
      {expired ? (
        <Button label={t('common.signIn')} onPress={() => router.replace(signInHref)} icon="log-in-outline" style={styles.action} />
      ) : null}
      {onRetry && !denied && !expired ? <Button label={t('common.retry')} onPress={onRetry} variant="outline" icon="refresh" style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  action: { marginTop: 12, minWidth: 160 },
  iconWrap: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
});
