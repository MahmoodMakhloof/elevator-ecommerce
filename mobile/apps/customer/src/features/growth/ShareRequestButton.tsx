/**
 * «شارك الطلب»: shares a public-safe link to a part request (see links.ts).
 * For the request detail header (owned by the market screens): mount it as
 * `headerRight: () => <ShareRequestButton requestId={id} reference={ref} />`.
 */

import { Pressable, Share, StyleSheet } from 'react-native';
import { Icon, useI18n, useTheme } from '@montra/core';
import { requestShareUrl } from './links';

/** `onInk`: white icon for the navy T-Offers header. */
export function ShareRequestButton({ requestId, reference, onInk }: { requestId: string; reference?: string | null; onInk?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const share = () => {
    void Share.share({ message: t('growth.shareRequest.message', { ref: reference ?? '', url: requestShareUrl(requestId) }) }).catch(() => undefined);
  };
  return (
    <Pressable onPress={share} accessibilityRole="button" accessibilityLabel={t('growth.shareRequest.action')} hitSlop={8} style={styles.btn}>
      <Icon name="share-social-outline" size={24} color={onInk ? theme.colors.onInk : theme.colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ btn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' } });
