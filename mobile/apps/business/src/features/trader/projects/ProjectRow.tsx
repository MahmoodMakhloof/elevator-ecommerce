import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { Price, Text, formatDate, traderApi, useI18n, useTheme } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';

/** Project card: name, city, my order number/status, my total and items count. */
export const ProjectRow = memo(function ProjectRow({ project, onPress }: { project: traderApi.TraderProject; onPress: (id: string) => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const order = project.order;
  return (
    <Pressable
      onPress={() => onPress(project.id)}
      accessibilityRole="button"
      accessibilityLabel={project.name}
      style={({ pressed }) => ({
        gap: 6,
        padding: theme.spacing.md,
        borderRadius: theme.radius.lg,
        borderWidth: order?.status === 'PENDING' ? 2 : 1,
        borderColor: order?.status === 'PENDING' ? theme.colors.electric : theme.colors.border,
        backgroundColor: pressed ? theme.colors.muted : theme.colors.card,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm }}>
        <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>
          {project.name}
        </Text>
        {order ? <StatusBadge kind="projectOrder" status={order.status} /> : <StatusBadge kind="project" status={project.status} />}
      </View>
      <Text variant="small">{[project.city, formatDate(order?.createdAt ?? project.createdAt, locale)].filter(Boolean).join(' · ')}</Text>
      {order ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, flexWrap: 'wrap' }}>
          <Text variant="small" style={{ writingDirection: 'ltr' }}>{`#${order.orderNumber}`}</Text>
          <Text variant="small">{t('trader.common.items', { count: order.itemsCount })}</Text>
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'baseline' }}>
            <Text variant="small">{t('trader.projects.yourTotal')}</Text>
            <Price amount={order.total} currency={order.currency || traderApi.STORE_CURRENCY} variant="label" />
          </View>
        </View>
      ) : (
        <Text variant="caption">{t('trader.projects.noOrder')}</Text>
      )}
    </Pressable>
  );
});
