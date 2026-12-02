/** Small cards on the home screen: continue an unsent draft, and the verification invitation. */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Card, Icon, Text, useI18n, useTheme, type IconName } from '@montra/core';

function Banner({ icon, title, body, onPress, tone }: { icon: IconName; title: string; body: string; onPress: () => void; tone: 'accent' | 'warning' }) {
  const theme = useTheme();
  const c = theme.colors;
  const bg = tone === 'warning' ? c.warningSoft : c.accent;
  const fg = tone === 'warning' ? c.warning : c.accentText;
  return (
    <Card onPress={onPress} accessibilityLabel={`${title}. ${body}`} style={{ backgroundColor: bg, borderColor: bg }}>
      <View style={styles.row}>
        <Icon name={icon} size={26} color={fg} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" style={{ color: fg }}>
            {title}
          </Text>
          <Text variant="caption">{body}</Text>
        </View>
        <Icon name="chevron-forward" size={18} color={fg} flipRTL />
      </View>
    </Card>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 2 },
});
