/** Top of the request page: what was asked (photos, voice, text, specs) and where. */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  ImageGrid,
  Text,
  VoiceNotePlayer,
  placeLabel,
  relativeTime,
  useI18n,
  useMarketCopy,
  type PartRequestDetail,
  ImageViewer,
} from '@montra/core';
import { MarketFiles } from './MarketFiles';
import { RequestLines } from './RequestLines';
import { SpecsChips } from './SpecsChips';
import { StatusBadge } from './StatusBadge';

export function RequestSummary({ request }: { request: PartRequestDetail }) {
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const [viewer, setViewer] = useState<number | null>(null);
  const images = request.images ?? [];

  return (
    <Card>
      <View style={styles.gap}>
        <View style={styles.titleRow}>
          <Text variant="heading" style={styles.flex} accessibilityRole="header">
            {request.title}
          </Text>
          <StatusBadge status={request.status} />
        </View>
        <Text variant="caption">
          {`${t('market.detail.reference', { ref: request.reference })} · ${placeLabel(request, locale)} · ${relativeTime(request.createdAt, t)}`}
        </Text>
        {request.status === 'OPEN' ? (
          <Text variant="small" tone="muted">
            {t('market.detail.expires', { time: relativeTime(request.expiresAt, t) })}
          </Text>
        ) : null}
        {request.status === 'OPEN' && request.reach ? (
          <Text variant="small" tone="muted" testID="request-reach">
            {request.reach.sentTo > 0
              ? mt('market.detail.reach', { count: request.reach.sentTo, sent: request.reach.sentTo, seen: request.reach.seenBy, offers: request.reach.offers })
              : mt('market.detail.reachPending')}
          </Text>
        ) : null}
        {images.length ? <ImageGrid images={images} size={84} onPressImage={setViewer} /> : null}
        {request.voiceNoteUrl ? <VoiceNotePlayer uri={request.voiceNoteUrl} /> : null}
        {request.storeItemId ? <Badge label={t('market.catalog.chip')} icon="lock-closed-outline" tone="primary" size="sm" style={styles.start} /> : null}
        {request.description ? <Text variant="body">{request.description}</Text> : null}
        {request.customerNote ? (
          <View style={styles.note}>
            <Text variant="label">{t('market.catalog.noteTitle')}</Text>
            <Text variant="body">{request.customerNote}</Text>
          </View>
        ) : null}
        {request.batchId && (request.batchSize ?? 0) > 1 ? (
          <Button
            label={t('market.batch.partOf', { count: request.batchSize ?? 0 })}
            variant="ghost"
            size="sm"
            icon="layers-outline"
            style={styles.start}
            onPress={() => router.push({ pathname: '/request/batch/[batchId]', params: { batchId: request.batchId ?? '' } })}
          />
        ) : null}
        <SpecsChips request={request} />
        {(request.lines?.length ?? 0) > 1 ? <RequestLines lines={request.lines!} /> : null}
        <MarketFiles files={request.attachments ?? []} title={t('market.lines.files')} />
      </View>
      <ImageViewer images={images} index={viewer} onClose={() => setViewer(null)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  note: { gap: 2 },
});
