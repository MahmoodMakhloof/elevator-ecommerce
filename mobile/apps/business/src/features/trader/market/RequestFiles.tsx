/**
 * The customer's attached files (Excel/PDF/Word…), private: opened through a
 * 5-minute link the API issues to traders the request was sent to.
 */

import { useState } from 'react';
import { View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Button, Text, config, marketApi, toast, useI18n, type MarketFileRef } from '@montra/core';

export function RequestFiles({ files }: { files: MarketFileRef[] }) {
  const { t } = useI18n();
  const [opening, setOpening] = useState<string | null>(null);
  if (!files.length) return null;
  const open = async (f: MarketFileRef) => {
    setOpening(f.url);
    try {
      const link = await marketApi.marketFileLink(f.url);
      await WebBrowser.openBrowserAsync(`${config.apiUrl}${link.path}`);
    } catch {
      toast.error(t('trader.lines.fileFailed'));
    } finally {
      setOpening(null);
    }
  };
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{t('trader.lines.files')}</Text>
      {files.map((f) => (
        <Button
          key={f.url}
          label={f.name}
          icon="document-attach-outline"
          variant="outline"
          fullWidth
          loading={opening === f.url}
          accessibilityLabel={t('trader.lines.openFile', { name: f.name })}
          onPress={() => void open(f)}
        />
      ))}
    </View>
  );
}
