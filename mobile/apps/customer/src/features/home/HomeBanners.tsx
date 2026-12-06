/** Small tinted rows on the Home: continue an unsent draft, and the verification invitation. */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, useI18n, useTheme, type IconName } from '@montra/core';

function Banner({ icon, title, body, onPress, tone }: { icon: IconName; title: string; body: string; onPress: () => void; tone: 'accent' | 'warning' }) {
  const theme = useTheme();
  const c = theme.colors;
  const bg = tone === 'warning' ? c.signalSoft : c.actionSoft;
  const fg = tone === 'warning' ? c.signalSoftText : c.actionText;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      style={({ pressed }) => [styles.row, { backgroundColor: bg, borderRadius: theme.radius.lg, opacity: pressed ? 0.85 : 1 }]}
    >
      <Icon name={icon} size={24} color={fg} />
      <View style={styles.flex}>
        <Text variant="label" style={{ color: fg }}>
          {title}
        </Text>
        <Text variant="small" tone="muted">
          {body}
        </Text>
      </View>
      <Icon name="chevron-forward" size={20} color={fg} flipRTL />
    </Pressable>
  );
}

export function DraftBanner() {
  const { t } = useI18n();
  return (
    <Banner
      icon="document-text-outline"
      tone="warning"
      title={t('home.continueDraft')}
      body={t('home.continueDraftHint')}
      onPress={() => router.push('/request/new')}
    />
  );
}

export function VerifyBanner() {
  const { t } = useI18n();
  return (
    <Banner
      icon="shield-checkmark-outline"
      tone="accent"
      title={`${t('home.verifyTitle')} ${t('home.verifyAction')}`}
      body={t('home.verifyBody')}
      // The verification screen itself asks guests to sign in.
      onPress={() => router.push('/settings/verification')}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 56 },
  flex: { flex: 1, gap: 4 },
});
