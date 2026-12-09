/**
 * «هات زميلك» (growth item 4): the signed-in user's invite code with a ready WhatsApp share,
 * the system share sheet, copy, and the invited friends (masked). Same content as the web card
 * (frontend-client/components/referral/InviteCard.tsx). Used by the customer app (/invite) and the
 * business app (/account/invite): traders invite colleagues too.
 */
import { Linking, Share, StyleSheet, View } from 'react-native';
import { me, type ReferralMe } from '../api/referral';
import { useApi } from '../hooks/useApi';
import { formatDate, formatMoney } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import { Badge } from './Badge';
import { Button } from './Button';
import { Card } from './Card';
import { copyToClipboard } from './CopyButton';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Loading } from './Loading';
import { SectionHeader } from './SectionHeader';
import { Text } from './Text';

const TONE = { WAITING: 'neutral', QUALIFIED: 'primary', REWARDED: 'success', REJECTED: 'danger' } as const;

export function InviteCard() {
  const { locale } = useI18n();
  const lang = locale === 'en' ? 'en' : 'ar';
  const { data, error, loading, reload } = useApi((signal) => me(lang, signal), [lang]);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  return <InviteCardView data={data} />;
}

export function InviteCardView({ data }: { data: ReferralMe }) {
  const { t, locale } = useI18n();
  if (!data.enabled) return <EmptyState icon="people-outline" title={t('common.referral.off')} message={t('common.referral.offHint')} />;
  const reward =
    data.reward.amount && data.reward.currency ? formatMoney(data.reward.amount, data.reward.currency, null, locale) : null;
  const earned = data.reward.currency ? formatMoney(data.stats.earned, data.reward.currency, null, locale) : String(data.stats.earned);
  return (
    <View style={styles.gap}>
      <Card>
        <View style={styles.gap}>
          <Text variant="title" accessibilityRole="header">
            {t('common.referral.title')}
          </Text>
          <Text variant="body">
            {reward ? t('common.referral.pitch', { amount: reward }) : t('common.referral.pitchNoReward')}
          </Text>
          <Text variant="caption">{t(`common.referral.when.${data.reward.qualifyOn}`)}</Text>
          {!data.reward.withdrawable ? <Text variant="caption">{t('common.referral.creditOnly')}</Text> : null}
          <View style={styles.codeRow}>
            <Text variant="caption">{t('common.referral.yourCode')}</Text>
            <Text variant="title" selectable accessibilityLabel={`${t('common.referral.yourCode')} ${data.code.split('').join(' ')}`}>
              {data.code}
            </Text>
          </View>
          <Button label={t('common.referral.whatsapp')} icon="logo-whatsapp" onPress={() => void Linking.openURL(data.whatsappUrl).catch(() => undefined)} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label={t('common.share')} variant="outline" icon="share-social-outline" onPress={() => void Share.share({ message: data.shareText }).catch(() => undefined)} />
            </View>
            <View style={styles.flex}>
              <Button label={t('common.referral.copyLink')} variant="outline" icon="copy-outline" onPress={() => void copyToClipboard(data.url)} />
            </View>
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.stats}>
          <Stat label={t('common.referral.invited')} value={String(data.stats.invited)} />
          <Stat label={t('common.referral.rewarded')} value={String(data.stats.rewarded)} />
          <Stat label={t('common.referral.earned')} value={earned} />
        </View>
        <Text variant="caption">{t('common.referral.cap', { used: data.stats.rewardedThisMonth, cap: data.stats.monthlyCap })}</Text>
      </Card>

      <SectionHeader title={t('common.referral.friends')} />
      {data.invites.length === 0 ? (
        <Text variant="caption">{t('common.referral.noFriends')}</Text>
      ) : (
        <Card>
          <View style={styles.gap}>
            {data.invites.map((i) => (
              <View key={i.id} style={styles.inviteRow}>
                <View style={styles.flex}>
                  <Text variant="body">{i.who}</Text>
                  <Text variant="caption">{formatDate(i.createdAt, locale)}</Text>
                </View>
                <Badge
                  tone={TONE[i.state]}
                  label={
                    i.state === 'REWARDED' && i.rewardAmount && i.rewardCurrency
                      ? formatMoney(i.rewardAmount, i.rewardCurrency, null, locale)
                      : t(`common.referral.state.${i.state}`)
                  }
                />
              </View>
            ))}
          </View>
        </Card>
      )}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="title">{value}</Text>
      <Text variant="caption">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  codeRow: { alignItems: 'center', gap: 4, paddingVertical: 8 },
  stats: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  stat: { alignItems: 'center', flex: 1, gap: 2 },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
