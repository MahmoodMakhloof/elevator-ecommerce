/**
 * OWNER: agent "ACCOUNT" — Privacy policy, terms and the account-deletion page
 * (all on the storefront), opened in an in-app browser tab. Used by the
 * sign-in screen, the join form and account settings.
 */

import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, View } from 'react-native';
import { Button, config, getT, toast, useI18n } from '@montra/core';

export function openLegalPage(path: '/privacy' | '/terms' | '/account/delete'): void {
  WebBrowser.openBrowserAsync(`${config.webUrl}${path}`).catch(() => toast.error(getT()('common.errors.network')));
}

export function LegalLinks({ withDeletion = false }: { withDeletion?: boolean }) {
  const { t } = useI18n();
  return (
    <View style={styles.row}>
      <Button label={t('common.legal.privacy')} variant="ghost" size="sm" onPress={() => openLegalPage('/privacy')} />
      <Button label={t('common.legal.terms')} variant="ghost" size="sm" onPress={() => openLegalPage('/terms')} />
      {withDeletion ? <Button label={t('common.legal.deletion')} variant="ghost" size="sm" onPress={() => openLegalPage('/account/delete')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' },
});
