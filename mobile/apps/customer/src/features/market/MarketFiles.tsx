/**
 * Private files on a request or offer (Excel/PDF/Word/CSV/images). Opening
 * asks the API for a 5-minute plain link (the file is private: the browser
 * cannot send our token) and opens it in the in-app browser.
 * Picking documents needs expo-document-picker (not a dependency yet), so the
 * app shows files; attaching them is done on the website.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Button, Text, config, marketApi, toast, useI18n, type MarketFileRef } from '@montra/core';

export async function openMarketFile(file: MarketFileRef, failed: string): Promise<void> {
  try {
    const link = await marketApi.marketFileLink(file.url);
    await WebBrowser.openBrowserAsync(`${config.apiUrl}${link.path}`);
  } catch {
    toast.error(failed);
  }
}

export function MarketFiles({ files, title }: { files: MarketFileRef[]; title: string }) {
  const { t } = useI18n();
  const [opening, setOpening] = useState<string | null>(null);
  if (!files.length) return null;
  return (
    <View style={styles.gap}>
      <Text variant="label">{title}</Text>
      {files.map((f) => (
        <Button
          key={f.url}
          label={f.name}
          variant="outline"
          icon="document-attach-outline"
          fullWidth
          loading={opening === f.url}
          accessibilityLabel={t('market.lines.openFile', { name: f.name })}
          onPress={async () => {
            setOpening(f.url);
            await openMarketFile(f, t('market.lines.fileFailed'));
            setOpening(null);
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ gap: { gap: 6 } });
