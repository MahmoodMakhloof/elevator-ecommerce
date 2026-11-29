import { useState } from 'react';
import * as Print from 'expo-print';
import * as WebBrowser from 'expo-web-browser';
import { View } from 'react-native';
import { Button, apiErrorMessage, config, toast, useI18n, useTheme } from '@montra/core';

export interface PrintableDoc {
  key: string;
  label: string;
  /** Loads the backend-rendered HTML (traderApi.*Html). */
  load: () => Promise<{ html: string }>;
}

/**
 * Print buttons for backend-rendered documents (delivery note, invoice) via
 * expo-print — the system dialog also offers "save as PDF" and sharing.
 * The trader portal page stays as a fallback link.
 */
export function PortalLink({ path, docs = [] }: { path: string; docs?: PrintableDoc[] }) {
  const { t } = useI18n();
  const theme = useTheme();
  const [busy, setBusy] = useState<string | null>(null);

  const print = async (doc: PrintableDoc) => {
    if (busy) return;
    setBusy(doc.key);
    try {
      const { html } = await doc.load();
      await Print.printAsync({ html });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('trader.common.printFailed')));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {docs.map((doc) => (
        <Button
          key={doc.key}
          label={doc.label}
          icon="print-outline"
          variant="outline"
          size="sm"
          loading={busy === doc.key}
          disabled={!!busy && busy !== doc.key}
          onPress={() => void print(doc)}
        />
      ))}
      <Button
        label={t('trader.common.openPortal')}
        icon="open-outline"
        variant="ghost"
        size="sm"
        onPress={() => void WebBrowser.openBrowserAsync(`${config.traderWebUrl}${path}`).catch(() => undefined)}
      />
    </View>
  );
}
