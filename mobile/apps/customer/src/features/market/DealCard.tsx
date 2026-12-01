/**
 * «هل اشتريت؟ ممّن؟ وبكم تقريبًا؟» (deal confirmation, COMPLETE-MARKET) on the
 * request screen: shown after a contact reveal until a final answer. BOUGHT
 * picks one of the revealed traders (auto when only one) + an optional amount.
 * The push «هل اشتريت القطعة؟» opens the request; this card is the answer.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Badge,
  Button,
  Card,
  Chip,
  Input,
  Text,
  errorMessage,
  marketApi,
  normalizeDigits,
  toast,
  useI18n,
  type DealOutcome,
  type PartRequestDetail,
} from '@montra/core';

const OUTCOMES: DealOutcome[] = ['BOUGHT', 'NOT_YET', 'BOUGHT_ELSEWHERE', 'GAVE_UP'];

export function DealCard({ request, onAnswered }: { request: PartRequestDetail; onAnswered: () => void }) {
  const { t } = useI18n();
  const traders = request.revealedTraders ?? [];
  const [editing, setEditing] = useState(false);
  const [outcome, setOutcome] = useState<DealOutcome | null>(null);
  const [traderId, setTraderId] = useState<string | null>(traders.length === 1 ? traders[0].id : null);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const deal = request.deal;
  const final = !!deal && deal.outcome !== 'NOT_YET';
  if (final && !editing) {
    const who = deal!.traderId ? traders.find((x) => x.id === deal!.traderId)?.companyName : null;
    return (
      <View style={styles.row}>
        <Badge label={t('market.deal.answered', { answer: who ? `${t(`market.deal.${deal!.outcome}`)} — ${who}` : t(`market.deal.${deal!.outcome}`) })} tone={deal!.outcome === 'BOUGHT' ? 'success' : 'neutral'} />
        <Button label={t('market.deal.change')} size="sm" variant="ghost" onPress={() => setEditing(true)} />
      </View>
    );
  }
  if (!request.dealCard && !editing) return null;

  const send = async () => {
    if (!outcome) return;
    const n = Number(normalizeDigits(amount).replace(/[,\s]/g, ''));
    setBusy(true);
    try {
      await marketApi.answerDeal(request.id, {
        outcome,
        traderId: outcome === 'BOUGHT' ? traderId ?? undefined : undefined,
        amount: (outcome === 'BOUGHT' || outcome === 'BOUGHT_ELSEWHERE') && n > 0 ? n : undefined,
      });
      toast.success(t('market.deal.thanks'));
      setEditing(false);
      onAnswered();
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <View style={styles.gap} nativeID="deal">
        <Text variant="subheading">{t('market.deal.title')}</Text>
        <Text variant="small" tone="muted">{t('market.deal.subtitle')}</Text>
        <View style={styles.wrap}>
          {OUTCOMES.map((o) => (
            <Chip key={o} label={t(`market.deal.${o}`)} selected={outcome === o} onPress={() => setOutcome(o)} />
          ))}
        </View>
        {outcome === 'BOUGHT' && traders.length > 1 ? (
          <View style={styles.gap}>
            <Text variant="label">{t('market.deal.fromWhom')}</Text>
            <View style={styles.wrap}>
              {traders.map((x) => (
                <Chip key={x.id} label={x.companyName} selected={traderId === x.id} onPress={() => setTraderId(x.id)} />
              ))}
            </View>
          </View>
        ) : null}
        {outcome === 'BOUGHT' || outcome === 'BOUGHT_ELSEWHERE' ? (
          <Input label={t('market.deal.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={12} />
        ) : null}
        <Button
          label={t('market.deal.send')}
          variant="electric"
          fullWidth
          loading={busy}
          disabled={!outcome || (outcome === 'BOUGHT' && !traderId)}
          onPress={() => void send()}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
});
