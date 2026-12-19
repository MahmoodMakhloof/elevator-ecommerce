/**
 * The customer Home's hero (web v12 HomeHero parity, 2026-12): the platform's one
 * promise as the screen's only title, «اسأل مساعد مونترا» (opens the assistant with
 * the question already sent), the catalogue search as a quiet link, and the four
 * services as four tiles, one tap each. The single reassurance line closes it.
 * Entrance: each piece rises in turn (Rise, instant with «reduce motion»).
 */

import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Icon, Rise, Text, pilotApi, useFontStyle, useI18n, useTheme, type IconName, type PilotSection } from '@montra/core';
import { usePilot } from './usePilot';

type ServiceKey = 'part' | 'tech' | 'tender' | 'cabin';
const SERVICES: Array<{ key: ServiceKey; href: Href; icon: IconName; testID: string; section?: PilotSection }> = [
  { key: 'part', href: '/request/new', icon: 'cube-outline', testID: 'home-quote-cta' },
  { key: 'tech', href: '/technicians/request', icon: 'construct-outline', testID: 'home-tech-cta', section: 'technicians' },
  { key: 'tender', href: '/tender', icon: 'business-outline', testID: 'home-tender-cta', section: 'tenders' },
  { key: 'cabin', href: '/project/studio', icon: 'layers-outline', testID: 'home-cabin-cta', section: 'studio' },
];

export function HomeHero() {
  const { t } = useI18n();
  const theme = useTheme();
  const font = useFontStyle();
  const pilot = usePilot();
  const c = theme.colors;
  const [question, setQuestion] = useState('');
  const services = SERVICES.filter((s) => !s.section || pilotApi.isSectionOpen(pilot, s.section));

  const ask = () => {
    const q = question.trim();
    setQuestion('');
    router.push(q ? { pathname: '/project/assistant', params: { q } } : '/project/assistant');
  };

  return (
    <View style={styles.hero}>
      <Rise index={0} style={styles.head}>
        <Text variant="small" tone="link">
          {t('roleHome.customer.badge')}
        </Text>
        <Text variant="title" accessibilityRole="header">
          {t('roleHome.customer.title')}
        </Text>
      </Rise>

      <Rise index={1}>
        <View style={[styles.ask, { backgroundColor: c.card, borderColor: c.borderStrong, borderRadius: theme.radius.md }]}>
          <Icon name="chatbubble-ellipses-outline" size={22} color={c.action} />
          <TextInput
            value={question}
            onChangeText={setQuestion}
            onSubmitEditing={ask}
            placeholder={t('roleHome.customer.askPlaceholder')}
            placeholderTextColor={c.textMuted}
            accessibilityLabel={t('roleHome.customer.askLabel')}
            returnKeyType="send"
            maxLength={500}
            style={[styles.input, { color: c.text }, font('400')]}
            testID="home-ask-input"
          />
          <Pressable
            onPress={ask}
            accessibilityRole="button"
            accessibilityLabel={t('roleHome.customer.askLabel')}
            style={({ pressed }) => [styles.askBtn, { backgroundColor: pressed ? c.primary : c.action, borderRadius: theme.radius.sm }]}
            testID="home-ask-submit"
          >
            <Text variant="label" style={{ color: c.onAction }}>
              {t('roleHome.customer.ask')}
            </Text>
          </Pressable>
        </View>
        <Pressable onPress={() => router.push('/shop/search')} accessibilityRole="search" accessibilityLabel={t('roleHome.customer.search')} style={styles.searchLink}>
          <Icon name="search-outline" size={18} color={c.actionText} />
          <Text variant="small" tone="link">
            {t('roleHome.customer.search')}
          </Text>
        </Pressable>
      </Rise>

      <Rise index={2} style={styles.servicesBlock}>
        <Text variant="subheading" accessibilityRole="header">
          {t('roleHome.customer.services.title')}
        </Text>
        <View style={styles.grid}>
          {services.map((s) => (
            <Pressable
              key={s.key}
              onPress={() => router.push(s.href)}
              accessibilityRole="button"
              accessibilityLabel={t(`roleHome.customer.services.${s.key}`)}
              testID={s.testID}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: pressed ? c.background : c.card, borderColor: c.border, borderRadius: theme.radius.lg },
              ]}
            >
              <View style={[styles.tileIcon, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
                <Icon name={s.icon} size={24} color={c.actionText} />
              </View>
              <Text variant="bodyStrong" numberOfLines={2}>
                {t(`roleHome.customer.services.${s.key}`)}
              </Text>
            </Pressable>
          ))}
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
  hero: { gap: 20 },
  head: { gap: 8 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingStart: 16, paddingEnd: 6, borderWidth: 1 },
  input: { flex: 1, minHeight: 48, fontSize: 16, textAlign: 'auto' },
  askBtn: { minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  searchLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  servicesBlock: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '47%', flexGrow: 1, minHeight: 112, padding: 16, gap: 12, borderWidth: 1 },
  tileIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  free: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
