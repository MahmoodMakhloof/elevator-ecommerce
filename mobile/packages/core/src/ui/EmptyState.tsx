import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Button, type ButtonVariant } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface EmptyStateProps {
  icon?: IconName;
  title?: string;
  message?: string;
  action?: { label: string; onPress: () => void; variant?: ButtonVariant; icon?: IconName };
  /** A quieter second step under the primary action (e.g. «اطلب عرض سعر» under a sign-in gate). */
  secondaryAction?: { label: string; onPress: () => void; icon?: IconName };
}

export function EmptyState({ icon = 'file-tray-outline', title, message, action, secondaryAction }: EmptyStateProps) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.wrap}>
      <View style={[styles.iconWrap, { backgroundColor: theme.colors.actionSoft, borderRadius: theme.radius.xl }]}>
        <Icon name={icon} size={34} color={theme.colors.actionText} />
      </View>
      <Text variant="subheading" center accessibilityRole="header" style={{ fontSize: 17 }}>
        {title ?? t('common.empty.title')}
      </Text>
      {message ? (
        <Text variant="caption" center>
          {message}
        </Text>
      ) : null}
      {action ? (
        <Button label={action.label} onPress={action.onPress} variant={action.variant ?? 'primary'} icon={action.icon} style={styles.action} />
      ) : null}
      {secondaryAction ? (
        <Button label={secondaryAction.label} onPress={secondaryAction.onPress} variant="ghost" icon={secondaryAction.icon} style={styles.secondary} />
      ) : null}
    </View>
  );
}

/** Placeholder for screens a feature agent has not built yet. */
export function ComingSoon({ title }: { title?: string }) {
  const { t } = useI18n();
  return <EmptyState icon="construct-outline" title={title ?? t('common.comingSoon')} message={t('common.comingSoonHint')} />;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  iconWrap: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  action: { marginTop: 12, minWidth: 180 },
  secondary: { minWidth: 180 },
});
