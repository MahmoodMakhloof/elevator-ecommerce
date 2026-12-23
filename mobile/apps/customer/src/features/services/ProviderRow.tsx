/** OWNER: agent "PROVIDERS". One provider in the directory: name, badge, services, rating, response rate. */

import { StyleSheet, View } from 'react-native';
import { Avatar, Badge, Card, Icon, Stars, Text, localizedName, useI18n, useTheme, type servicesApi } from '@montra/core';
import { TrustBadges } from './ContractKit';

type ProviderCard = servicesApi.ProviderCard;

export function ProviderRow({ provider, onPress }: { provider: ProviderCard; onPress: () => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const p = provider;
  return (
    <Card onPress={onPress} accessibilityLabel={p.displayName}>
      <View style={styles.row}>
        <Avatar name={p.displayName} uri={p.logo} size={52} />
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
              {p.displayName}
            </Text>
            {p.featured ? <Badge label={t('services.directory.featured')} tone="electric" /> : null}
          </View>
          <View style={styles.titleRow}>
            <Icon name="shield-checkmark" size={14} color={theme.colors.success} />
            <Text variant="small" numberOfLines={1} style={styles.flex}>
              <Text variant="small" tone="success">{t(`services.kind.${p.kind}`)}</Text>
              {p.categories.length ? ` · ${p.categories.map((c) => localizedName(c, locale)).join(' · ')}` : ''}
            </Text>
          </View>
          <TrustBadges trust={p.trust} />
          <View style={styles.titleRow}>
            {p.ratingCount > 0 ? (
              <>
                <Stars rating={p.rating} size={12} />
                <Text variant="small" tone="muted">
                  {t('services.directory.reviews', { count: p.ratingCount })}
                </Text>
              </>
            ) : (
              <Text variant="small" tone="muted">
                {t('services.directory.noReviews')}
              </Text>
            )}
            {p.responseRate != null ? (
              <Text variant="small" tone="muted">
                {' · '}
                {t('services.directory.responseRate', { rate: p.responseRate })}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
});
