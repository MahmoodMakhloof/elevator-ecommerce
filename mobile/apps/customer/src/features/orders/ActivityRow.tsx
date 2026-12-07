/**
 * One «طلباتي» row: a small type label over the card each type already uses in
 * its own list screen, so a row looks the same here and there. Every row opens
 * the existing `[id]` detail screen.
 */

import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Badge, Card, Text, formatDate, localizedName, placeLabel, relativeTime, useI18n } from '@montra/core';
import { RequestCard } from '../market/RequestCard';
import { BatchCard } from '../market/BatchCard';
import { OrderCard } from '../store/components/OrderCard';
import { returnTone } from '../store/lib/status';
import { CabinOrderCard } from '../projects/cabin/CabinOrderCard';
import { ServiceRequestCard } from '../projects/services/ServiceRequestCard';
import { MaintenanceCard } from '../projects/services/MaintenanceCard';
import { ProjectCard } from '../projects/project/ProjectCard';
import { ContractRow } from '../services/ContractKit';
import { jobStatusTone } from '../services/status';
import { ServiceBadges, TenderStatusBadge } from '../tenders/kit';
import { ListingCard } from '../used/kit';
import type { ActivityItem } from './activity';

const go = (href: unknown) => router.push(href as Href);

function Body({ item }: { item: ActivityItem }) {
  const { t, locale } = useI18n();
  switch (item.kind) {
    case 'request':
      if (item.batch) return <BatchCard batchId={item.batch.batchId} size={item.batch.size} requests={item.batch.requests} />;
      return <RequestCard item={item.data} onPress={() => go({ pathname: '/request/[id]', params: { id: item.data.id } })} />;
    case 'order':
      return <OrderCard order={item.data} />;
    case 'job': {
      const j = item.data;
      return (
        <Card onPress={() => go({ pathname: '/technicians/jobs/[id]', params: { id: j.id } })} accessibilityLabel={j.title}>
          <View style={styles.gap}>
            <View style={styles.row}>
              <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
                {j.title}
              </Text>
              <Badge label={t(`services.status.${j.status}`)} tone={jobStatusTone(j.status)} />
            </View>
            <Text variant="small" tone="muted">
              {localizedName(j.category, locale)} · {j.reference} · {placeLabel(j, locale)} · {relativeTime(j.createdAt, t)}
            </Text>
            <Text variant="caption" tone={j.offersCount ? 'electric' : 'muted'}>
              {t('services.jobs.offers', { count: j.offersCount })}
            </Text>
          </View>
        </Card>
      );
    }
    case 'tender': {
      const x = item.data;
      return (
        <Card onPress={() => go({ pathname: '/tender/[id]', params: { id: x.id } })} accessibilityLabel={x.title}>
          <View style={styles.row}>
            <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
              {x.title}
            </Text>
            <TenderStatusBadge status={x.status} />
          </View>
          <ServiceBadges services={x.services} />
          <Text variant="caption" tone="muted">
            {t('tenders.list.meta', { ref: x.reference, date: formatDate(x.deadline, locale, true), companies: x.participantsCount, bids: x.bidsCount })}
          </Text>
        </Card>
      );
    }
    case 'cabin':
      return <CabinOrderCard order={item.data} onPress={() => go({ pathname: '/project/cabin-orders/[id]', params: { id: item.data.id } })} />;
    case 'contract':
      return <ContractRow c={item.data} party={item.data.provider.displayName} onPress={() => go({ pathname: '/technicians/contracts/[id]', params: { id: item.data.id } })} />;
    case 'service':
      return <ServiceRequestCard request={item.data} onPress={() => go({ pathname: '/project/services/[id]', params: { id: item.data.id } })} />;
    case 'maintenance':
      return <MaintenanceCard contract={item.data} onPress={() => go({ pathname: '/project/maintenance/[id]', params: { id: item.data.id } })} />;
    case 'project':
      return <ProjectCard project={item.data} onPress={() => go({ pathname: '/project/[id]', params: { id: item.data.id } })} />;
    case 'used':
      return <ListingCard item={item.data} showStatus />;
    case 'return': {
      const r = item.data;
      const status = r.aggregateStatus ?? r.status;
      const kind = r.returnType === 'REFUND_ONLY' ? t('store.returns.kindRefund') : t('store.returns.kindExchange');
      return (
        <Card onPress={() => go({ pathname: '/shop/returns/[id]', params: { id: r.id } })} accessibilityLabel={t('store.returns.number', { ref: r.returnNumber })}>
          <View style={styles.row}>
            <Text variant="bodyStrong" style={styles.flex}>
              {t('store.returns.number', { ref: r.returnNumber })}
            </Text>
            <Badge label={t(`store.returnStatus.${status}`)} tone={returnTone(status)} />
          </View>
          <Text variant="caption">{`${kind} · ${formatDate(r.requestedAt, locale)}`}</Text>
        </Card>
      );
    }
  }
}

export function ActivityRow({ item, showKind }: { item: ActivityItem; showKind: boolean }) {
  const { t } = useI18n();
  return (
    <View style={styles.gap}>
      {showKind ? (
        <Text variant="small" tone="muted">
          {t(`nav.orders.kind.${item.kind}`)}
        </Text>
      ) : null}
      <Body item={item} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
