import * as WebBrowser from 'expo-web-browser';
import { View } from 'react-native';
import { Button, Text, config, useI18n, useTheme } from '@montra/core';

/**
 * Printing (delivery note, invoice) needs a printer dialog the app does not
 * ship (no expo-print). The portal page has it, so link there; the trader
 * signs in on the web if needed.
 */
export function PortalLink({ path }: { path: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="caption">{t('trader.common.printHint')}</Text>
      <Button
        label={t('trader.common.openPortal')}
        icon="print-outline"
        variant="outline"
        size="sm"
        onPress={() => void WebBrowser.openBrowserAsync(`${config.traderWebUrl}${path}`).catch(() => undefined)}
      />
    </View>
  );
}
