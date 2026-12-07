/**
 * The customer Home's hero (web v11 HomeHero parity): one promise as the screen's only
 * title, the catalogue search, and the Home's one primary action «اطلب عروض أسعار»
 * (the open market: /request/new), with the two quick ways in, a photo or a voice note.
 * The single reassurance line sits under the actions, where the customer hesitates (ق١٠).
 * Entrance: each piece rises in turn (Rise, instant with «reduce motion»).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Icon, Rise, Text, useI18n, useTheme } from '@montra/core';

export function HomeHero() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const search = t('roleHome.customer.search');
  return (
    <View style={styles.hero}>
      <Rise index={0}>
        <Text variant="title" accessibilityRole="header">
          {t('roleHome.customer.title')}
        </Text>
      </Rise>
      <Rise index={1}>
        <Pressable
          onPress={() => router.push('/shop/search')}
          accessibilityRole="search"
          accessibilityLabel={search}
          style={({ pressed }) => [
            styles.search,
            { backgroundColor: pressed ? c.background : c.card, borderColor: c.borderStrong, borderRadius: theme.radius.md },
          ]}
        >
          <Icon name="search-outline" size={20} color={c.textMuted} />
          <Text variant="caption" tone="muted" style={styles.flex}>
            {search}
          </Text>
        </Pressable>
      </Rise>
      <Rise index={2} style={styles.actions}>
        <Button label={t('roleHome.customer.primary')} size="lg" fullWidth onPress={() => router.push('/request/new')} testID="home-quote-cta" />
        <View style={styles.quick}>
          <Button
            label={t('roleHome.customer.photo')}
            icon="camera-outline"
            variant="outline"
            style={styles.flex}
            onPress={() => router.push({ pathname: '/request/new', params: { mode: 'camera' } })}
          />
          <Button
            label={t('roleHome.customer.voice')}
            icon="mic-outline"
            variant="outline"
            style={styles.flex}
            onPress={() => router.push({ pathname: '/request/new', params: { mode: 'voice' } })}
          />
        </View>
      </Rise>
      <Rise index={3} style={styles.free}>
        <Icon name="checkmark-circle-outline" size={20} color={c.success} />
        <Text variant="small" tone="muted" style={styles.flex}>
          {t('roleHome.customer.free')}
        </Text>
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 16, borderWidth: 1 },
  actions: { gap: 12 },
  quick: { flexDirection: 'row', gap: 12 },
  free: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
