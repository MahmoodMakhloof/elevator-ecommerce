/**
 * Excel import / export of the supplier's listings (trader mode; owner and
 * SALES, who manage products). The portal's /dashboard/listings page does it:
 * export GET /supplier/listings/export/excel (my listings) and
 * GET /supplier/listings/export/catalog (every catalog item to price), import
 * POST /supplier/listings/upload/excel with a dry-run review.
 *
 * Why a portal link and not an in-app download: the file is an .xlsx (not
 * printable, so expo-print cannot share it) and the business app has neither
 * expo-file-system nor expo-sharing to save it and open the share sheet.
 * Adding them means a new native build; the session must never travel in a
 * URL, so the portal page (signed in there) does the file work.
 */

import { StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Card, config, Divider, Icon, ListItem, SectionHeader, Text, useI18n, useTheme } from '@montra/core';

const open = () => void WebBrowser.openBrowserAsync(`${config.traderWebUrl}/dashboard/listings`).catch(() => undefined);

export function ExcelCard() {
  const { t } = useI18n();
  const theme = useTheme();
  const external = <Icon name="open-outline" size={18} color={theme.colors.textMuted} />;
  return (
    <Card style={styles.card}>
      <SectionHeader title={t('shared.settings.excelTitle')} />
      <Text variant="caption">{t('shared.settings.excelIntro')}</Text>
      <ListItem
        leading="download-outline"
        title={t('shared.settings.excelExport')}
        subtitle={t('shared.settings.excelExportHint')}
        trailing={external}
        onPress={open}
        accessibilityHint={t('shared.settings.opensPortal')}
      />
      <Divider inset={48} />
      <ListItem
        leading="cloud-upload-outline"
        title={t('shared.settings.excelImport')}
        subtitle={t('shared.settings.excelImportHint')}
        trailing={external}
        onPress={open}
        accessibilityHint={t('shared.settings.opensPortal')}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
});
