/** Status cards on the verification screen: verified, pending, rejected (with the reviewer's reason). */

import { StyleSheet, View } from 'react-native';
import { Card, Icon, Text, formatDate, useI18n, useTheme, type MyVerification } from '@montra/core';

export function VerificationStatus({ mine }: { mine: MyVerification }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const latest = mine.latest;

  const card = (icon: 'checkmark-circle' | 'time-outline' | 'close-circle', color: string, bg: string, title: string, lines: Array<string | null | undefined>) => (
    <Card style={{ backgroundColor: bg, borderColor: color }}>
      <View style={styles.row} accessible accessibilityLiveRegion="polite">
        <Icon name={icon} size={28} color={color} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" style={{ color }}>
            {title}
          </Text>
          {lines.filter((l): l is string => !!l).map((l) => (
            <Text key={l} variant="caption">
              {l}
            </Text>
          ))}
        </View>
      </View>
    </Card>
  );

  return (
    <View style={styles.gap}>
      {mine.proType
        ? card('checkmark-circle', c.success, c.successSoft, t(`market.verification.verified${mine.proType}`), [
            mine.companyName,
            mine.verifiedAt ? t('market.verification.verifiedSince', { date: formatDate(mine.verifiedAt, locale) }) : null,
          ])
        : null}
      {latest?.status === 'PENDING'
        ? card('time-outline', c.warning, c.warningSoft, t('market.verification.pendingTitle'), [
            t('market.verification.pending'),
            `${t(`market.verification.${latest.type}`)} · ${formatDate(latest.createdAt, locale)}`,
          ])
        : null}
      {latest?.status === 'REJECTED'
        ? card('close-circle', c.danger, c.dangerSoft, t('market.verification.rejectedTitle'), [
            latest.rejectionReason,
            t('market.verification.rejectedHint'),
          ])
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  flex: { flex: 1, gap: 2 },
});
