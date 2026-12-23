/**
 * OWNER: agent "TENDERS". Bidder-side trust blocks of a tender (scale, bidders
 * already in, the customer's seriousness, after-award follow-up). Split out of
 * the retired provider ContractKit: the «خدمات» mode moved to the customer app
 * (docs/SERVICES.md), the trader mode still bids on SUPPLY tenders. Copy: i18n `contracts`.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Input, Stars, Text, apiErrorMessage, currencyLabel, tendersApi, toast, useI18n } from '@montra/core';

/** Scale, bidders already in, and the customer's seriousness (bidder views). */
export function TeaserTrust({ teaser }: { teaser: Pick<tendersApi.TenderTeaser, 'scale' | 'currency' | 'companiesJoined' | 'customer'> }) {
  const { t, locale } = useI18n();
  const s = teaser.scale;
  const parts = [
    s?.buildingType ? t(`contracts.tender.building.${s.buildingType}`) : null,
    s?.floors ? t('contracts.tender.floorsN', { count: s.floors }) : null,
    s?.elevatorsCount ? t('contracts.tender.elevatorsN', { count: s.elevatorsCount }) : null,
    s?.valueBand ? `${t(`contracts.tender.band.${s.valueBand}`)} ${currencyLabel(teaser.currency, locale)}` : null,
  ].filter(Boolean);
  const c = teaser.customer;
  return (
    <View style={styles.gapSm}>
      {parts.length ? <Text variant="small">{parts.join(' · ')}</Text> : null}
      {teaser.companiesJoined != null ? (
        <Text variant="small" tone="muted">
          {t('contracts.tender.joined', { count: teaser.companiesJoined })}
        </Text>
      ) : null}
      {c ? (
        <Text variant="small" tone="muted">
          {c.published === 0
            ? t('contracts.tender.firstTender')
            : [
                t('contracts.tender.customer', { count: c.published }),
                c.awarded ? t('contracts.tender.awarded', { count: c.awarded }) : null,
                c.cancelled ? t('contracts.tender.cancelled', { count: c.cancelled }) : null,
                c.awarded && c.awardRate != null ? t('contracts.tender.awardRate', { rate: c.awardRate }) : null,
                c.reliability.average != null ? t('contracts.tender.reliability', { avg: c.reliability.average, count: c.reliability.count }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}

/** «المشروع ماشي؟» after the award; the winner also rates the customer. */
export function FollowUpBox({
  mine,
  other,
  otherKey,
  submit,
  rate,
}: {
  mine: tendersApi.TenderProgress | null;
  other: tendersApi.TenderProgress | null;
  otherKey: 'otherCompany' | 'otherCustomer';
  submit: (s: tendersApi.TenderProgress) => Promise<unknown>;
  rate?: { allowed: boolean; done: { rating: number } | null; submit: (rating: number, comment?: string) => Promise<unknown> };
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const go = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      toast.success(t('contracts.toast.saved'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('contracts.toast.failed')));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card>
      <View style={styles.gapSm}>
        <Text variant="bodyStrong">{t('contracts.tender.followUp')}</Text>
        <View style={styles.wrap}>
          {tendersApi.TENDER_PROGRESS.map((p) => (
            <Chip key={p} label={t(`contracts.tender.progress.${p}`)} selected={mine === p} disabled={!!busy} onPress={() => void go(p, () => submit(p))} />
          ))}
        </View>
        {other ? (
          <Text variant="small" tone="muted">
            {t(`contracts.tender.${otherKey}`, { status: t(`contracts.tender.progress.${other}`) })}
          </Text>
        ) : null}
        {rate ? (
          rate.done ? (
            <Text variant="small">{t('contracts.tender.yourRating', { rating: rate.done.rating })}</Text>
          ) : rate.allowed ? (
            <View style={styles.gapSm}>
              <Text variant="small">{t('contracts.tender.rateCustomer')}</Text>
              <Stars rating={stars} size={28} onChange={setStars} />
              <Input label={t('contracts.tender.comment')} value={comment} onChangeText={setComment} multiline />
              <Button label={t('contracts.tender.sendRating')} size="sm" disabled={!stars} loading={busy === 'rate'} onPress={() => void go('rate', () => rate.submit(stars, comment.trim() || undefined))} />
            </View>
          ) : null
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gapSm: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
