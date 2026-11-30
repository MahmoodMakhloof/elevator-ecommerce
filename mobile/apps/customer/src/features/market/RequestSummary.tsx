/** Top of the request page: what was asked (photos, voice, text, specs) and where. */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Card,
  ImageGrid,
  Text,
  VoiceNotePlayer,
  flag,
  placeLabel,
  relativeTime,
  useI18n,
  type PartRequestDetail,
  ImageViewer,
} from '@montra/core';
import { MarketFiles } from './MarketFiles';
import { RequestLines } from './RequestLines';
import { SpecsChips } from './SpecsChips';
import { StatusBadge } from './StatusBadge';

export function RequestSummary({ request }: { request: PartRequestDetail }) {
  const { t, locale } = useI18n();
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
          {`${t('market.detail.reference', { ref: request.reference })} · ${flag(request.countryCode)} ${placeLabel(request, locale)} · ${relativeTime(request.createdAt, t)}`}
        </Text>
        {request.status === 'OPEN' ? (
          <Text variant="small" tone="muted">
            {t('market.detail.expires', { time: relativeTime(request.expiresAt, t) })}
          </Text>
        ) : null}
        {images.length ? <ImageGrid images={images} size={84} onPressImage={setViewer} /> : null}
        {request.voiceNoteUrl ? <VoiceNotePlayer uri={request.voiceNoteUrl} /> : null}
        {request.description ? <Text variant="body">{request.description}</Text> : null}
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
});
