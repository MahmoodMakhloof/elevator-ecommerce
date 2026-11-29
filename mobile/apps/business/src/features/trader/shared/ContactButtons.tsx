import { Linking, View } from 'react-native';
import { Button, useI18n, useTheme } from '@montra/core';
import { phoneDigits } from './format';

/**
 * Call / WhatsApp the customer for delivery. WhatsApp is how the region
 * coordinates drivers, so it sits next to the plain call.
 */
export function ContactButtons({ phone, name }: { phone: string | null | undefined; name: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const digits = phoneDigits(phone);
  if (!digits) return null;
  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
      <Button
        label={t('trader.common.call')}
        icon="call-outline"
        variant="outline"
        size="sm"
        accessibilityLabel={t('trader.orders.callA11y', { name })}
        onPress={() => void Linking.openURL(`tel:+${digits}`).catch(() => undefined)}
      />
      <Button
        label={t('trader.common.whatsapp')}
        icon="logo-whatsapp"
        variant="whatsapp"
        size="sm"
        accessibilityLabel={t('trader.orders.whatsappA11y', { name })}
        onPress={() => void Linking.openURL(`https://wa.me/${digits}`).catch(() => undefined)}
      />
    </View>
  );
}
