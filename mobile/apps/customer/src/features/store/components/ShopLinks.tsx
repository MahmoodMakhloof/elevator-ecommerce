/**
 * OWNER: agent "customer-store".
 * Shortcuts to the buyer's own store pages (orders, returns, wallet,
 * rewards). They need an account, so a guest gets the sign-in sheet first
 * and then continues to the page they tapped (Back returns to the Store tab).
 * «دليل الأسعار» opens the web /prices page.
 */

import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Card, ListItem, useI18n, type IconName } from '@montra/core';
import { requireAuth } from '../../../lib/auth';
import { openWebPage } from '../../account/links';

const LINKS: Array<{ path: string; icon: IconName; key: string }> = [
  { path: '/shop/orders', icon: 'receipt-outline', key: 'store.links.orders' },
  { path: '/shop/returns', icon: 'return-down-back-outline', key: 'store.links.returns' },
  { path: '/shop/wallet', icon: 'wallet-outline', key: 'store.links.wallet' },
  { path: '/shop/loyalty', icon: 'ribbon-outline', key: 'store.links.loyalty' },
  { path: '/shop/favorites', icon: 'heart-outline', key: 'store.links.favorites' },
];

export function ShopLinks() {
  const { t } = useI18n();
  return (
    <Card padded={false}>
      <View style={styles.list}>
        {LINKS.map((l) => (
          <ListItem
            key={l.path}
            title={t(l.key)}
            leading={l.icon}
            onPress={() => {
              if (requireAuth(l.path)) router.push(l.path as Href);
            }}
          />
        ))}
        {/* Public price guide on the website (no account needed). */}
        <ListItem title={t('store.links.prices')} leading="pricetags-outline" onPress={() => void openWebPage('/prices')} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ list: {} });
