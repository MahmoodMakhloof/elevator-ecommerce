import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsOffline } from '../api/connectivity';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

/**
 * Slim strip shown while API requests are failing for lack of connection;
 * hides itself on the next answer from the server. Mount once in the root layout.
 */
export function OfflineBanner() {
  const offline = useIsOffline();
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  if (!offline) return null;
  return (
    <View
      style={[styles.bar, { backgroundColor: theme.colors.danger, paddingTop: insets.top + 6 }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      pointerEvents="none"
    >
      <Icon name="cloud-offline-outline" size={16} color="#fff" />
      <Text variant="caption" style={styles.text}>
        {t('common.states.offlineBanner')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  text: { color: '#fff', flexShrink: 1, textAlign: 'center' },
});
