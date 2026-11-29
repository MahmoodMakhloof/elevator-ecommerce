import { StyleSheet, View } from 'react-native';
import { Card, Icon, Text, formatDate, useI18n, useTheme, type projectsApi } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';
import { projectRef } from '../shared/labels';

/** One project in a list: name, reference, status and its size at a glance. */
export function ProjectCard({ project, onPress }: { project: projectsApi.ProjectSummary; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const bomCount = project._count?.bomItems ?? 0;
  return (
    <Card onPress={onPress} accessibilityLabel={`${project.name}, ${t(`projects.status.project.${project.status}`)}`}>
      <View style={{ gap: theme.spacing.sm }}>
        <View style={styles.row}>
          <Text variant="subheading" numberOfLines={1} style={{ flex: 1 }}>
            {project.name}
          </Text>
          <StatusBadge kind="project" status={project.status} />
        </View>
        <Text variant="caption" style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }}>
          {projectRef(project.id)} · {formatDate(project.createdAt, locale)}
        </Text>
        <View style={[styles.row, { gap: theme.spacing.lg }]}>
          <Meta icon="business-outline" text={t('projects.card.buildings', { count: project.buildingsCount })} />
          <Meta icon="swap-vertical-outline" text={t('projects.card.elevators', { count: project.elevatorsCount })} />
          <Meta icon="list-outline" text={t('projects.card.bomLines', { count: bomCount })} />
        </View>
      </View>
    </Card>
  );
}

function Meta({ icon, text }: { icon: 'business-outline' | 'swap-vertical-outline' | 'list-outline'; text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { gap: 4 }]}>
      <Icon name={icon} size={16} color={theme.colors.textMuted} />
      <Text variant="caption">{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' } });
