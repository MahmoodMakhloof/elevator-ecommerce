/**
 * A-Status: the verification state as one calm hero card — a 72 px status
 * circle, one title, one line, and the three review floors (الإرسال ·
 * المراجعة · التوثيق) on core's FloorIndicator. Verified, pending, rejected
 * (with the reviewer's reason). Renders nothing before the first application.
 */

import { StyleSheet, View } from 'react-native';
import { FloorIndicator, Icon, Text, elevation, formatDate, useI18n, useTheme, type IconName, type MyVerification } from '@montra/core';

type Kind = 'approved' | 'pending' | 'rejected';

export function verificationKind(mine: MyVerification): Kind | null {
  if (mine.latest?.status === 'PENDING') return 'pending';
  if (mine.proType) return 'approved';
  if (mine.latest?.status === 'REJECTED') return 'rejected';
  return null;
}

export function VerificationStatus({ mine }: { mine: MyVerification }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const c = theme.colors;
  const kind = verificationKind(mine);
  if (!kind) return null;

  const look: Record<Kind, { icon: IconName; fg: string; bg: string; title: string; body: string | null; floor: number }> = {
    pending: {
      icon: 'time-outline',
      fg: c.signalStrong,
      bg: c.signalSoft,
      title: t('onboarding.status.pendingTitle'),
      body: t('onboarding.status.pendingBody'),
      floor: 1,
    },
    approved: {
      icon: 'shield-checkmark-outline',
      fg: c.success,
      bg: c.successSoft,
      title: t(`market.verification.verified${mine.proType ?? 'TECHNICIAN'}`),
      body: [mine.companyName, mine.verifiedAt ? t('market.verification.verifiedSince', { date: formatDate(mine.verifiedAt, locale) }) : null]
        .filter(Boolean)
        .join(' · ') || null,
      floor: 3,
    },
    rejected: {
      icon: 'close-circle-outline',
      fg: c.danger,
      bg: c.dangerSoft,
      title: t('market.verification.rejectedTitle'),
      body: [mine.latest?.rejectionReason, t('market.verification.rejectedHint')].filter(Boolean).join(' '),
      floor: -1,
    },
  };
  const l = look[kind];
  const steps = [t('onboarding.status.floors.sent'), t('onboarding.status.floors.review'), t('onboarding.status.floors.verified')];

  return (
    <View
      style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.xl }, elevation(1)]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.circle, { backgroundColor: l.bg }]}>
        <Icon name={l.icon} size={34} color={l.fg} />
      </View>
      <Text variant="heading" center style={styles.title} accessibilityRole="header">
        {l.title}
      </Text>
      {l.body ? (
        <Text variant="caption" tone="muted" center>
          {l.body}
        </Text>
      ) : null}
      {kind !== 'rejected' ? <FloorIndicator steps={steps} current={l.floor} size="md" style={styles.floors} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, alignItems: 'center', gap: 16 },
  circle: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, lineHeight: 28 },
  floors: { alignSelf: 'stretch', marginTop: 4 },
});
