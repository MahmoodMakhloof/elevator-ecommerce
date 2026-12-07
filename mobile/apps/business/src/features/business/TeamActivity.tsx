/**
 * «سجل نشاط الفريق» (owner only, part of the «الفريق» tab): what team members
 * did for the business through the owner endpoints — GET /business/team/activity,
 * newest first, 20 per page with «عرض المزيد». Same data as the portal team page.
 * The list state lives in TeamScreen (usePagedList) so pull-to-refresh reloads both.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar, Badge, Button, Divider, ScreenState, Text, businessApi, formatDate, useI18n, type PagedList } from '@montra/core';
import { Surface } from './dense/Surface';
import { space } from './dense/tokens';

/** `offer.send` → `offerSend` (catalog key); anything unknown reads as `other`. */
export function activityKindKey(kind: string): string {
  const key = String(kind || '').replace(/\.(\w)/g, (_, c: string) => c.toUpperCase());
  return KNOWN_KINDS.has(key) ? key : 'other';
}

const KNOWN_KINDS = new Set([
  'offerSend',
  'offerWithdraw',
  'requestDecline',
  'offerFile',
  'offerDealReport',
  'orderStatus',
  'orderCash',
  'orderDeliveryFailed',
  'orderDeliveryFee',
  'orderCannotSource',
  'deliveryNoteCreate',
  'deliveryNoteConfirm',
  'returnStatus',
  'listingCreate',
  'listingUpdate',
  'listingDelete',
  'listingBulk',
  'itemRequestCreate',
  'itemRequestCancel',
  'cabinOrderAccept',
  'cabinOrderReject',
  'cabinOrderStatus',
  'cabinCatalogUpdate',
  'other',
]);

export function TeamActivity({ list }: { list: PagedList<businessApi.TeamActivityItem> }) {
  const { t, locale } = useI18n();
  return (
    <View style={styles.wrap}>
      <Text variant="subheading" accessibilityRole="header" style={styles.title}>
        {t('business.team.activity.title')}
      </Text>
      <Text variant="caption" tone="muted">
        {t('business.team.activity.intro')}
      </Text>
      <ScreenState
        loading={list.loading && list.items.length === 0}
        error={list.items.length ? null : list.error}
        onRetry={list.reload}
        rows={3}
        isEmpty={!list.loading && !list.error && list.items.length === 0}
        empty={{ icon: 'time-outline', title: t('business.team.activity.empty'), message: t('business.team.activity.emptyHint') }}
        noPermission={{ message: t('business.team.ownerOnly') }}
      >
        <Surface padded={false}>
          {list.items.map((r, i) => {
            const who = r.member.name ?? r.member.phone ?? t('business.team.activity.unknownMember');
            return (
              <View key={r.id}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.row} accessible accessibilityLabel={`${who} · ${t(`business.team.activity.kinds.${activityKindKey(r.kind)}`)}`}>
                  <Avatar name={who} size={36} />
                  <View style={styles.flex}>
                    <Text variant="label" numberOfLines={1}>
                      {who}
                    </Text>
                    <Text variant="small">{t(`business.team.activity.kinds.${activityKindKey(r.kind)}`)}</Text>
                    <Text variant="caption" tone="muted" tabular>
                      {formatDate(r.createdAt, locale, true)}
                      {r.entityId ? ` · ${t('business.team.activity.reference', { ref: r.entityId.slice(0, 8) })}` : ''}
                    </Text>
                  </View>
                  {r.member.role ? <Badge label={t(`business.team.roles.${r.member.role}`)} tone="neutral" /> : null}
                </View>
              </View>
            );
          })}
        </Surface>
        {list.moreError ? (
          <Pressable onPress={() => void list.loadMore()} accessibilityRole="button" style={styles.more}>
            <Text variant="caption" tone="danger">
              {t('business.team.activity.moreFailed')}
            </Text>
          </Pressable>
        ) : list.hasMore ? (
          <Button label={t('business.team.activity.loadMore')} variant="ghost" onPress={() => void list.loadMore()} loading={list.loadingMore} />
        ) : null}
      </ScreenState>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.s8 },
  title: { fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s12, padding: space.s16, minHeight: 44 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  more: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
