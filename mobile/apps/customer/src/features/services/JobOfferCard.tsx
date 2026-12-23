/**
 * One technician's or company's offer on a job, comparable without opening it (the parts
 * OfferCard's sibling): who, their rating, the expected cost on one line (or the monthly price
 * of a maintenance contract), the visit fee, when they can come, and «تواصل». The rest of the
 * card opens the offer (past work, note, rating, report).
 *   lead     the first offer: 2 px action border when there is something to compare;
 *   primary  its «تواصل» is the screen's one primary button (nobody contacted yet).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import {
  Avatar,
  Badge,
  Button,
  Icon,
  Price,
  Text,
  elevation,
  formatMoney,
  formatNumber,
  joinList,
  moneyParts,
  useI18n,
  useTheme,
  type IconName,
  type servicesApi,
} from '@montra/core';

export interface JobOfferCardProps {
  offer: servicesApi.JobOffer;
  decimals: number;
  lead: boolean;
  primary: boolean;
  /** Opened from the rating reminder: this is the offer to rate. */
  marked?: boolean;
  busy?: boolean;
  onOpen: () => void;
  onContact: () => void;
}

export function JobOfferCard({ offer, decimals, lead, primary, marked, busy, onOpen, onContact }: JobOfferCardProps) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const p = offer.provider;
  const money = (v: servicesApi.JobOffer['visitFee']) => formatMoney(v, offer.currency, decimals, locale);
  const rating = p.ratingCount > 0 ? formatNumber(p.rating, 1) : null;
  const kind = t(`services.kind.${p.kind}`);
  const contract = offer.monthlyPrice != null && offer.visitsPerMonth != null && offer.months != null;

  const range = offer.estimateMin != null && offer.estimateMax != null && Number(offer.estimateMax) > Number(offer.estimateMin);
  const cost = contract
    ? { label: t('buyer.contract.monthly'), text: money(offer.monthlyPrice ?? null) }
    : offer.estimateMin != null
      ? { label: t('services.job.estimate'), text: range ? `${money(offer.estimateMin)} – ${money(offer.estimateMax)}` : money(offer.estimateMin) }
      : null;
  const visit = offer.visitFee == null ? null : Number(offer.visitFee) > 0 ? t('services.job.visitFeeIs', { amount: money(offer.visitFee) }) : t('services.job.freeVisit');

  const facts: Array<{ icon: IconName; text: string }> = [
    ...(contract
      ? [
          {
            icon: 'repeat-outline' as const,
            text: `${t('buyer.contract.visitsValue', { count: offer.visitsPerMonth ?? 0 })} ${t('services.job.perMonth')} · ${t('buyer.contract.monthsValue', { count: offer.months ?? 0 })}`,
          },
        ]
      : []),
    ...(visit ? [{ icon: 'search-outline' as const, text: visit }] : []),
    ...(offer.availability ? [{ icon: 'time-outline' as const, text: offer.availability }] : []),
  ];
  const contact = offer.contacted ? t('services.job.contactDetails') : t('services.job.contact');
  const label = joinList([p.displayName, kind, rating ? `${rating} (${p.ratingCount})` : null, cost ? `${cost.label} ${cost.text}` : null, ...facts.map((f) => f.text), offer.contacted ? t('services.job.contacted') : null], locale);

  return (
    <Pressable
      onPress={onOpen}
      accessible={false}
      style={[
        styles.card,
        { backgroundColor: c.card, borderRadius: theme.radius.lg, borderColor: lead || marked ? c.action : 'transparent' },
        lead || marked ? null : elevation(1),
      ]}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={t('journey.offers.openHint')}
        testID="job-offer-row"
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}
      >
        <View style={styles.head}>
          <Avatar name={p.displayName} uri={p.logo} size={44} square={p.kind === 'COMPANY'} />
          <View style={styles.who}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.name}>
              {p.displayName}
            </Text>
            <View style={styles.meta}>
              {rating ? <Icon name="star" size={13} color={c.star} /> : null}
              <Text variant="small" tabular numberOfLines={1} style={styles.detail}>
                {rating ? <Text variant="small" style={[styles.detail, styles.strong, { color: c.text }]}>{rating}</Text> : null}
                {rating ? ` (${p.ratingCount}) · ` : ''}
                {kind}
              </Text>
            </View>
          </View>
          {offer.contacted ? <Badge label={t('services.job.contacted')} tone="verified" size="sm" /> : null}
        </View>

        {cost ? (
          <View style={styles.cost}>
            <Text variant="small" tone="muted" style={styles.detail}>
              {cost.label}
            </Text>
            {range && !contract ? (
              <CostRange min={offer.estimateMin} max={offer.estimateMax} currency={offer.currency} decimals={decimals} />
            ) : (
              <Price amount={contract ? offer.monthlyPrice : offer.estimateMin} currency={offer.currency} decimals={decimals} variant="heading" currencyStyle={styles.currency} />
            )}
          </View>
        ) : null}

        {facts.length ? (
          <View style={[styles.facts, { borderTopColor: c.divider }]}>
            {facts.map((f) => (
              <View key={f.icon} style={styles.fact}>
                <Icon name={f.icon} size={18} color={c.textMuted} />
                <Text variant="small" numberOfLines={2} style={[styles.detail, { color: c.text }]}>
                  {f.text}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {offer.note ? (
          <Text variant="small" tone="muted" numberOfLines={2} style={styles.detail}>
            {offer.note}
          </Text>
        ) : null}
      </Pressable>

      <View style={styles.actions}>
        <Button
          label={contact}
          accessibilityLabel={`${contact}: ${p.displayName}`}
          variant={primary ? 'primary' : 'actionOutline'}
          loading={busy}
          onPress={onContact}
          style={styles.main}
        />
        <Button label={t('journey.offers.open')} accessibilityLabel={`${t('journey.offers.open')}: ${p.displayName}`} variant="outline" onPress={onOpen} />
      </View>
    </Pressable>
  );
}

/** «400 – 900 ج.م»: two amounts, the currency once, left to right. */
export function CostRange({ min, max, currency, decimals, variant = 'heading' }: { min: servicesApi.JobOffer['estimateMin']; max: servicesApi.JobOffer['estimateMax']; currency: string; decimals: number; variant?: 'heading' | 'bodyStrong' }) {
  const { locale } = useI18n();
  const theme = useTheme();
  const a = moneyParts(min, currency, decimals, locale);
  const b = moneyParts(max, currency, decimals, locale);
  const cur = (
    <Text variant="caption" style={[styles.currency, { color: theme.colors.textMuted }]}>
      {a.currency}
    </Text>
  );
  return (
    <Text variant={variant} tabular style={styles.ltr}>
      {locale === 'ar' ? null : cur}
      {locale === 'ar' ? '' : ' '}
      {`${a.number} – ${b.number}`}
      {locale === 'ar' ? ' ' : ''}
      {locale === 'ar' ? cur : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2, padding: 14, gap: 12 },
  open: { gap: 12 },
  pressed: { opacity: 0.7 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '700' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  detail: { fontSize: 13, flexShrink: 1 },
  strong: { fontWeight: '700' },
  cost: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  currency: { fontSize: 13, fontWeight: '500' },
  ltr: { writingDirection: 'ltr' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 8, borderTopWidth: 1, paddingTop: 12 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 8 },
  main: { flex: 1 },
});
