import { useState } from 'react';
import { View } from 'react-native';
import {
  Badge,
  ImageGrid,
  Text,
  VoiceNotePlayer,
  flag,
  formatDate,
  localizedName,
  placeLabel,
  relativeTime,
  useI18n,
  useTheme,
  type TraderMarketRequest,
  ImageViewer,
} from '@montra/core';
import { Section } from '../shared/Section';
import { RequesterBadge } from './RequesterBadge';
import { RequestFiles } from './RequestFiles';

/** Everything the customer sent: photos (tap for full screen), voice note, text and specs chips. */
export function RequestDetails({ request }: { request: TraderMarketRequest }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const images = request.images ?? [];
  const specs = request.specs ?? {};
  const expired = new Date(request.expiresAt).getTime() <= Date.now();

  const chips: Array<{ label: string; tone?: 'warning' | 'neutral' }> = [];
  if (request.category) chips.push({ label: localizedName({ nameAr: request.category.nameAr, nameEn: request.category.name }, locale) });
  if (request.brand) chips.push({ label: request.brand });
  if (request.quantity > 1) chips.push({ label: t('trader.market.quantity', { count: request.quantity }) });
  if (specs.horsepower) chips.push({ label: t('trader.request.horsepower', { value: specs.horsepower }) });
  if (specs.speed) chips.push({ label: specs.speed });
  if (specs.agentOnly) chips.push({ label: t('trader.request.agentOnly'), tone: 'warning' });
  if (specs.withInstallation) chips.push({ label: t('trader.request.withInstallation') });

  return (
    <Section title={t('trader.request.details')} icon="document-text-outline">
      <Text variant="small" selectable>
        {`${request.reference} · ${flag(request.countryCode)} ${placeLabel(request, locale)} · ${relativeTime(request.createdAt, t)}`}
      </Text>
      <RequesterBadge requester={request.requester} />
      {images.length ? <ImageGrid images={images} size={96} onPressImage={setViewerIndex} /> : null}
      {request.voiceNoteUrl ? (
        <View style={{ gap: 6 }}>
          <Text variant="label">{t('trader.request.voiceNote')}</Text>
          <VoiceNotePlayer uri={request.voiceNoteUrl} />
        </View>
      ) : null}
      {request.description ? (
        <Text variant="body" selectable>
          {request.description}
        </Text>
      ) : null}
      {chips.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {chips.map((c) => (
            <Badge key={c.label} label={c.label} tone={c.tone ?? 'neutral'} />
          ))}
        </View>
      ) : null}
      {(request.lines?.length ?? 0) > 1 ? (
        <View style={{ gap: 4 }}>
          <Text variant="label">{t('trader.lines.listTitle', { count: request.lines!.length })}</Text>
          {request.lines!.map((l) => (
            <Text key={l.no} variant="body" selectable>
              {`${l.no}. ${l.name} — ${t('trader.lines.qty', { count: l.quantity })}${l.unit ? ` ${l.unit}` : ''}${l.kind === 'SERVICE' ? ` · ${t('trader.lines.service')}` : ''}`}
            </Text>
          ))}
        </View>
      ) : null}
      <RequestFiles files={request.attachments ?? []} />
      <Text variant="small">
        {t('trader.market.offers', { count: request.offersCount })}
        {' · '}
        {expired ? t('trader.market.expired') : t('trader.market.expires', { when: formatDate(request.expiresAt, locale, true) })}
      </Text>
      <ImageViewer images={images} index={viewerIndex} onClose={() => setViewerIndex(null)} />
    </Section>
  );
}
