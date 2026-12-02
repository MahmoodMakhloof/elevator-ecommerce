import { StyleSheet, View } from 'react-native';
import { Text, useI18n, useTheme, type projectsApi } from '@montra/core';

const STEPS = ['draft', 'confirmed', 'quoted', 'awarded'] as const;

/**
 * Where the project stands: BOM draft → sent to Montra → quotation ready →
 * awarded (ترسية). Derived from status + bomConfirmedAt + orders, the same
 * signals the web lifecycle uses.
 */
export function ProjectLifecycle({ project, hasQuote }: { project: projectsApi.ProjectDetail; hasQuote: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const awarded = project.status === 'ORDERED' || project.projectOrders.length > 0;
  const current = awarded ? 3 : hasQuote || project.status === 'QUOTED' ? 2 : project.bomConfirmedAt ? 1 : 0;
  if (project.status === 'CANCELLED') return null;
  return (
    <View
      style={[styles.row, { gap: 4 }]}
      accessible
      accessibilityLabel={t('projects.lifecycle.a11y', { step: t(`projects.lifecycle.${STEPS[current]}`) })}
    >
      {STEPS.map((step, i) => {
        const reached = i <= current;
        return (
          <View key={step} style={styles.step}>
            <View style={[styles.row, { gap: 4 }]}>
              <View style={[styles.dot, { backgroundColor: reached ? c.primary : c.muted }]}>
                <Text variant="small" tone={reached ? 'inverse' : 'muted'}>
                  {i + 1}
                </Text>
              </View>
              {i < STEPS.length - 1 ? <View style={[styles.bar, { backgroundColor: i < current ? c.primary : c.border }]} /> : null}
            </View>
            <Text variant="small" tone={reached ? 'default' : 'muted'} numberOfLines={2}>
              {t(`projects.lifecycle.${step}`)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  step: { flex: 1, gap: 4 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bar: { flex: 1, height: 2, borderRadius: 1 },
});
