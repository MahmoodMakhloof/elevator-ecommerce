/**
 * Attach private files (Excel/PDF/Word/CSV/images) to a part request: picked
 * with core `pickDocuments`, uploaded at once to POST /market/files (signed in
 * only, so picking asks guests to sign in first). Limits mirror the backend:
 * MAX_REQUEST_FILES per request, MARKET_FILE_MAX_MB each, accepted extensions
 * only (the server checks the bytes again). Numbers inside files cannot be
 * masked, so the hint warns about it.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  MARKET_FILE_MAX_MB,
  Text,
  apiErrorMessage,
  marketApi,
  pickDocuments,
  toast,
  useI18n,
  type MarketFileRef,
} from '@montra/core';

function kb(size: number): string {
  return size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
}

export function AttachFiles({
  value,
  onChange,
  max,
  beforePick,
}: {
  value: MarketFileRef[];
  onChange: (files: MarketFileRef[]) => void;
  max: number;
  /** Return false to stop (e.g. the guest is asked to sign in). */
  beforePick?: () => boolean;
}) {
  const { t } = useI18n();
  const [uploading, setUploading] = useState(false);

  const add = async () => {
    if (beforePick && !beforePick()) return;
    let picked;
    try {
      picked = await pickDocuments({ multiple: max - value.length > 1, maxSizeMb: MARKET_FILE_MAX_MB, types: marketApi.MARKET_FILE_PICKER_TYPES });
    } catch {
      toast.error(t('common.errors.generic'));
      return;
    }
    if (picked.tooLarge.length) toast.error(t('market.files.tooLarge', { names: picked.tooLarge.join(', '), max: MARKET_FILE_MAX_MB }));
    const bad = picked.files.filter((f) => !marketApi.isMarketFileName(f.name));
    if (bad.length) toast.error(t('market.files.badType', { names: bad.map((f) => f.name).join(', ') }));
    const ok = picked.files.filter((f) => marketApi.isMarketFileName(f.name));
    const room = Math.max(0, max - value.length);
    if (ok.length > room) toast.info(t('market.files.max', { max }));
    if (!ok.length || !room) return;
    setUploading(true);
    const added: MarketFileRef[] = [];
    try {
      for (const f of ok.slice(0, room)) added.push(await marketApi.uploadMarketFile(f));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('market.files.uploadFailed')));
    } finally {
      setUploading(false);
      if (added.length) onChange([...value, ...added]);
    }
  };

  return (
    <View style={styles.list}>
      <Text variant="label">{t('market.files.label')}</Text>
      <Text variant="caption">{t('market.files.hint', { max, mb: MARKET_FILE_MAX_MB })}</Text>
      {value.map((f) => (
        <View key={f.url} style={styles.row}>
          <Text variant="small" style={styles.flex} numberOfLines={1}>
            {f.name} · {kb(f.size)}
          </Text>
          <Button
            label={t('market.files.remove')}
            variant="ghost"
            size="sm"
            onPress={() => onChange(value.filter((x) => x.url !== f.url))}
            accessibilityLabel={t('market.files.removeFile', { name: f.name })}
          />
        </View>
      ))}
      <Button
        label={t('market.files.attach')}
        variant="outline"
        icon="attach-outline"
        loading={uploading}
        disabled={value.length >= max}
        onPress={() => void add()}
        accessibilityLabel={t('market.files.attach')}
      />
      {value.length ? <Text variant="small" tone="muted">{t('market.lines.filesMaskedNote')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
