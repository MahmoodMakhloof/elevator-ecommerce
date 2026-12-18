import { View } from 'react-native';
import { Card, Text, formatDate, useI18n, useTheme, type projectsApi, joinList, localizeCity } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';

/** One installation / maintenance / repair request in a list. */
export function ServiceRequestCard({ request, onPress }: { request: projectsApi.ServiceRequest; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const type = t(`projects.services.type.${request.type}`);
  return (
    <Card onPress={onPress} accessibilityLabel={`${type}, ${request.referenceCode}, ${t(`projects.status.service.${request.status}`)}`}>
      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="subheading" style={{ flex: 1 }} numberOfLines={1}>
            {type}
          </Text>
          <StatusBadge kind="service" status={request.status} />
        </View>
        <Text variant="caption">
          {request.referenceCode} · {joinList([localizeCity(request.city, locale), request.governorate])} · {formatDate(request.createdAt, locale)}
        </Text>
        {request.status === 'PENDING_PAYMENT' || (request.status === 'ACCEPTED' && request.depositStatus === 'PENDING') ? (
          <Text variant="label" tone="warning">
            {t('projects.services.actionNeeded')}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
