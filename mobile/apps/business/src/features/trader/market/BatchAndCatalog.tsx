/**
 * v11 quote cart, trader side.
 *  - RequestBatchSection: «ضمن طلب من N قطع» and the sibling requests THIS
 *    trader also received (backend `batchSiblings`), each opening its own
 *    request, so the trader can price them together.
 *  - RequestCatalogCard: the customer asked for this exact catalog item
 *    (`catalogItem`, identity locked on the customer side) + their own note.
 */

import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Icon, Text, assetUrl, useI18n, useTheme, type TraderMarketRequest } from '@montra/core';
import { Image } from 'expo-image';
import { Section } from '../shared/Section';

/** True when the request is part of a real batch (2+ parts). */
export const isBatched = (r: { batchId?: string | null; batchSize?: number | null }) => !!r.batchId && (r.batchSize ?? 0) > 1;

export function RequestBatchSection({ request }: { request: TraderMarketRequest }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  if (!isBatched(request)) return null;
  const siblings = (request.batchSiblings ?? []).filter((s) => s.id !== request.id);

  return (
    <Section
      title={t('trader.batch.chip', { count: request.batchSize ?? 0 })}
      icon="layers-outline"
    >
      {siblings.length ? (
        <>
          <Text variant="small" tone="muted">
            {t('trader.batch.siblingsHint')}
          </Text>
          <View style={{ gap: theme.spacing.xs }}>
            {siblings.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => router.push({ pathname: '/trader/request/[id]', params: { id: s.id } })}
                accessibilityRole="link"
                accessibilityLabel={t('trader.batch.openSibling', { title: s.title })}
                style={({ pressed }) => ({
                  minHeight: 48,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.sm,
                  paddingVertical: theme.spacing.xs,
                  borderTopWidth: 1,
                  borderTopColor: c.divider,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Icon name="cube-outline" size={20} color={c.textMuted} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="body" numberOfLines={1}>
                    {s.title}
                  </Text>
                  <Text variant="small" tone="muted">
                    {`${s.reference} · ${t('trader.lines.qty', { count: s.quantity })}`}
                  </Text>
                </View>
                <Icon name="chevron-forward" size={20} color={c.textMuted} />
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <Text variant="small" tone="muted">
          {t('trader.batch.noSiblings')}
        </Text>
      )}
    </Section>
  );
}

export function RequestCatalogCard({ request }: { request: TraderMarketRequest }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const item = request.catalogItem;
  if (!item && !request.customerNote) return null;
  const image = assetUrl(item?.image ?? null);

  return (
    <Section title={item ? t('trader.batch.catalogTitle') : undefined} icon={item ? 'lock-closed-outline' : undefined}>
      {item ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
          {image ? (
            <Image source={{ uri: image }} style={{ width: 64, height: 64, borderRadius: theme.radius.md, backgroundColor: c.muted }} contentFit="contain" />
          ) : (
            <View style={{ width: 64, height: 64, borderRadius: theme.radius.md, backgroundColor: c.muted, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="cube-outline" size={24} color={c.textMuted} />
            </View>
          )}
          <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
            <Badge label={t('trader.batch.catalogChip')} icon="lock-closed-outline" tone="primary" size="sm" />
            <Text variant="label" numberOfLines={2} selectable>
              {item.name}
            </Text>
          </View>
        </View>
      ) : null}
      {item ? (
        <Text variant="small" tone="muted">
          {t('trader.batch.catalogHint')}
        </Text>
      ) : null}
      {request.customerNote ? (
        <View style={{ gap: 2 }}>
          <Text variant="label">{t('trader.batch.customerNote')}</Text>
          <Text variant="body" selectable>
            {request.customerNote}
          </Text>
        </View>
      ) : null}
    </Section>
  );
}
