/**
 * The supply side, once, at the end of the customer Home (web v11 TradersSection):
 * a parts trader or cabin factory goes to «مونترا للأعمال» (the business app when
 * installed, else the trader portal); a technician or company starts in this app
 * (joinAsPro: the onboarding for a guest). Not for somebody who said they are a
 * building owner (CustomerHome). Two text links, no filled
 * button: the Home's one primary action is «اطلب عروض أسعار».
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { Card, Icon, Text, isSignedIn, useI18n, useTheme } from '@montra/core';
import { joinAsPro, openBusinessApp } from '../onboarding/flow';

export function HomeJoin() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const link = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={({ pressed }) => [styles.link, pressed ? { opacity: 0.7 } : null]}>
      <Text variant="label" tone="link" style={styles.flex}>
        {label}
      </Text>
      <Icon name="chevron-forward" size={20} color={c.actionText} flipRTL />
    </Pressable>
  );
  return (
    <Card>
      <View style={styles.gap}>
        <Text variant="subheading" accessibilityRole="header">
          {t('roleHome.customer.join.title')}
        </Text>
        <Text variant="small" tone="muted">
          {t('roleHome.customer.join.body')}
        </Text>
        <View>
          {link(t('roleHome.customer.join.trader'), () => void openBusinessApp())}
          <View style={[styles.hairline, { backgroundColor: c.divider }]} />
          {link(t('roleHome.customer.join.pro'), () => joinAsPro(isSignedIn()))}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 8 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  hairline: { height: StyleSheet.hairlineWidth },
});
