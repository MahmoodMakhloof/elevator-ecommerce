import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { SkeletonBox } from './Skeleton';
import { Text } from './Text';
import { useTheme } from './theme';

export interface LoadingProps {
  label?: string;
  /** Small inline spinner (inside a row or next to a control) instead of filling the screen. */
  inline?: boolean;
  /**
   * Full-screen shape. docs/DESIGN_PREMIUM.md rule 12: never a spinner in the
   * middle of the screen, so the default is a generic content skeleton
   * ('list' = stacked rows, 'detail' = title + hero + cards). 'spinner' keeps
   * the old centred indicator for the rare screen that has no content shape.
   */
  shape?: 'detail' | 'list' | 'spinner';
}

export function Loading({ label, inline = false, shape = 'detail' }: LoadingProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const a11yLabel = label ?? t('common.a11y.loading');
  if (inline || shape === 'spinner') {
    return (
      <View style={inline ? styles.inline : styles.full} accessibilityRole="progressbar" accessibilityLabel={a11yLabel}>
        <ActivityIndicator size={inline ? 'small' : 'large'} color={theme.colors.electric} />
        {label ? <Text variant="caption">{label}</Text> : null}
      </View>
    );
  }
  return (
    <View style={styles.skeleton} accessibilityRole="progressbar" accessibilityLabel={a11yLabel}>
      {shape === 'detail' ? (
        <>
          <SkeletonBox height={24} width="60%" />
          <SkeletonBox height={14} width="40%" />
          <SkeletonBox height={160} style={styles.gapTop} />
          <SkeletonBox height={88} />
          <SkeletonBox height={88} />
        </>
      ) : (
        Array.from({ length: 6 }).map((_, i) => <SkeletonBox key={i} height={76} />)
      )}
      {label ? (
        <Text variant="caption" tone="muted" style={styles.label}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 },
  skeleton: { flex: 1, padding: 16, gap: 12 },
  gapTop: { marginTop: 8 },
  label: { textAlign: 'center' },
});
