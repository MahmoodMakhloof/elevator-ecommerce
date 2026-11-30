/**
 * The offer's optional file (e.g. the customer's Excel priced, a PDF quote):
 * core `pickDocuments` → POST /market/files (private), at most
 * MAX_OFFER_FILES, MARKET_FILE_MAX_MB each, accepted extensions only (the
 * server checks the bytes again). Numbers inside a file cannot be masked.
 */

import { useState } from 'react';
import { View } from 'react-native';
import {
  Button,
  MARKET_FILE_MAX_MB,
  MAX_OFFER_FILES,
  Text,
  apiErrorMessage,
  marketApi,
  pickDocuments,
  toast,
  useI18n,
  type MarketFileRef,
} from '@montra/core';

export function OfferFile({ value, onChange }: { value: MarketFileRef[]; onChange: (files: MarketFileRef[]) => void }) {
  const { t } = useI18n();
  const [uploading, setUploading] = useState(false);

  const add = async () => {
    let picked;
    try {
      picked = await pickDocuments({ maxSizeMb: MARKET_FILE_MAX_MB, types: marketApi.MARKET_FILE_PICKER_TYPES });
    } catch {
      toast.error(t('common.errors.generic'));
      return;
    }
    if (picked.tooLarge.length) toast.error(t('trader.files.tooLarge', { names: picked.tooLarge.join(', '), max: MARKET_FILE_MAX_MB }));
    const file = picked.files[0];
    if (!file) return;
    if (!marketApi.isMarketFileName(file.name)) {
      toast.error(t('trader.files.badType', { names: file.name }));
      return;
    }
    setUploading(true);
    try {
      const ref = await marketApi.uploadMarketFile(file);
      onChange([...value, ref].slice(-MAX_OFFER_FILES));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('trader.files.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{t('trader.files.label')}</Text>
      <Text variant="caption">{t('trader.files.hint', { mb: MARKET_FILE_MAX_MB })}</Text>
      {value.map((f) => (
        <View key={f.url} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text variant="small" style={{ flex: 1 }} numberOfLines={1}>
            {f.name}
          </Text>
          <Button
            label={t('trader.files.remove')}
            variant="ghost"
            size="sm"
            onPress={() => onChange(value.filter((x) => x.url !== f.url))}
            accessibilityLabel={t('trader.files.removeFile', { name: f.name })}
          />
        </View>
      ))}
      {value.length < MAX_OFFER_FILES ? (
        <Button
          label={t('trader.files.attach')}
          icon="attach-outline"
          variant="outline"
          size="sm"
          loading={uploading}
          onPress={() => void add()}
          accessibilityLabel={t('trader.files.attach')}
          style={{ alignSelf: 'flex-start' }}
        />
      ) : null}
      {value.length ? <Text variant="small" tone="muted">{t('trader.files.masked')}</Text> : null}
    </View>
  );
}
