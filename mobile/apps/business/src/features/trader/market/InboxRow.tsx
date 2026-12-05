import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import {
  Icon,
  Text,
  assetUrl,
  flag,
  formatMoney,
  placeLabel,
  relativeTime,
  useI18n,
  useTheme,
  type InboxItem,
} from '@montra/core';
import { RequesterBadge } from './RequesterBadge';

/**
 * One request in the inbox. Unseen rows get an accent border and a «جديد»
 * pill so a trader scanning between customers spots fresh demand at once.
 * Memoised: the list re-renders on every 30 s poll.
 */
export const InboxRow = memo(function InboxRow({ item, onPress }: { item: InboxItem; onPress: (id: string) => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const thumb = item.images?.[0];
  const activeOffer = item.myOffer && item.myOffer.status === 'ACTIVE' ? item.myOffer : null;
  // Ended requests (tabs closed/history) show why instead of the «new» pill.
  const ended = item.status && item.status !== 'OPEN' ? item.status : null;

  const offerLine = activeOffer ? (
    <Text variant="label" tone="primary">
      {t('trader.market.yourOffer', {
        price: formatMoney(activeOffer.minPrice, activeOffer.currency, item.country.currencyDecimals, locale),
      })}
    </Text>
  ) : item.myOffer?.status === 'WITHDRAWN' ? (
    <Text variant="caption">{t('trader.market.offerWithdrawn')}</Text>
  ) : item.myOffer?.status === 'EXPIRED' ? (
    <Text variant="caption">{t('trader.market.offerExpired')}</Text>
  ) : item.offersCount > 0 ? (
    <Text variant="caption">{t('trader.market.offers', { count: item.offersCount })}</Text>
  ) : (
    <Text variant="label" tone="success">
      {t('trader.market.noOffersYet')}
    </Text>
  );

  return (
    <Pressable
      onPress={() => onPress(item.id)}
      accessibilityRole="button"
      accessibilityLabel={t('trader.market.openRequestA11y', { title: item.title })}
      accessibilityHint={!item.seen ? t('trader.market.unseenA11y') : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: theme.spacing.md,
        padding: theme.spacing.md,
        borderRadius: theme.radius.lg,
        borderWidth: item.seen ? 1 : 2,
        borderColor: item.seen ? c.border : c.electric,
        backgroundColor: pressed ? c.muted : c.card,
      })}
    >
      {thumb ? (
        <Image
          source={{ uri: assetUrl(thumb) ?? thumb }}
          style={{ width: 72, height: 72, borderRadius: theme.radius.sm, backgroundColor: c.muted }}
          contentFit="cover"
          recyclingKey={thumb}
          transition={120}
        />
      ) : (
        <View style={{ width: 72, height: 72, borderRadius: theme.radius.sm, backgroundColor: c.muted, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={item.images === null ? 'mic-outline' : 'image-outline'} size={24} color={c.textMuted} />
        </View>
      )}
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm }}>
          <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
            {item.title}
          </Text>
          {ended ? (
            <View style={{ backgroundColor: c.muted, borderRadius: theme.radius.full, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text variant="small">{t(`trader.market.status${ended}`)}</Text>
            </View>
          ) : !item.seen ? (
            <View style={{ backgroundColor: c.electric, borderRadius: theme.radius.full, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text variant="small" style={{ color: c.onElectric, fontWeight: '700' }}>
                {t('trader.market.newBadge')}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="small" numberOfLines={1}>
          {`${flag(item.countryCode)} ${placeLabel(item, locale)} · ${relativeTime(item.createdAt, t)}`}
          {(item.lineCount ?? 1) > 1
            ? ` · ${t('trader.lines.listTitle', { count: item.lineCount ?? 1 })}`
            : item.quantity > 1
              ? ` · ${t('trader.market.quantity', { count: item.quantity })}`
              : ''}
          {item.brand && (item.lineCount ?? 1) <= 1 ? ` · ${item.brand}` : ''}
        </Text>
        <RequesterBadge requester={item.requester} />
        {offerLine}
        {item.myOffer?.contacted ? (
          <Text variant="small" tone="success">
            {t('trader.market.contacted')}
          </Text>
        ) : null}
        {/* Deal confirmation: the customer said they bought from me (or from someone else). */}
        {item.myOffer?.deal?.status === 'CONFIRMED' ? (
          <Text variant="small" tone="success">
            {item.myOffer.deal.amount != null
              ? t('trader.market.dealConfirmedAmount', { amount: formatMoney(item.myOffer.deal.amount, item.myOffer.deal.currency ?? item.myOffer.currency, item.country.currencyDecimals, locale) })
              : t('trader.market.dealConfirmed')}
          </Text>
        ) : item.myOffer?.deal?.status === 'LOST' ? (
          <Text variant="small" tone="muted">
            {t('trader.market.dealLost')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});
