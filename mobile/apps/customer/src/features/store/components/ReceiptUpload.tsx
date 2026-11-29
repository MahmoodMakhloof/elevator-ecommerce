/**
 * OWNER: agent "customer-store".
 * Attach a transfer receipt: photo from camera or gallery → compressed →
 * private /upload/receipt → `onSubmit(url, reference)`. Shared by the order
 * payment step and wallet top-ups (`withReference` only for orders).
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { apiErrorMessage, Button, Card, Input, Text, toast, useI18n, useTheme } from '@montra/core';
import { pickAndUploadReceipt } from '../lib/receipt';

export interface ReceiptUploadProps {
  title?: string;
  withReference?: boolean;
  onSubmit: (url: string, reference?: string) => Promise<void>;
}

export function ReceiptUpload({ title, withReference, onSubmit }: ReceiptUploadProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [reference, setReference] = useState('');
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  const pick = async (source: 'camera' | 'gallery') => {
    setUploading(true);
    try {
      const res = await pickAndUploadReceipt(source);
      if (res.status === 'denied') {
        toast.error(source === 'camera' ? t('common.media.permissionCamera') : t('common.media.permissionGallery'));
        return;
      }
      if (res.status === 'uploaded') {
        setUrl(res.url);
        setLocalUri(res.localUri);
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t('common.media.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  const send = async () => {
    if (!url) return;
    setSending(true);
    try {
      await onSubmit(url, reference.trim() || undefined);
      toast.success(t('store.receipt.sent'));
      setUrl(null);
      setLocalUri(null);
      setReference('');
    } catch (err) {
      toast.error(apiErrorMessage(err, t('store.receipt.failed')));
    } finally {
      setSending(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text variant="subheading">{title ?? t('store.receipt.title')}</Text>
      <Text variant="caption">{t('store.receipt.hint')}</Text>
      {url ? (
        <View style={[styles.done, { borderColor: theme.colors.success, borderRadius: theme.radius.md }]}>
          {localUri ? <Image source={{ uri: localUri }} style={styles.thumb} contentFit="cover" /> : null}
          <Text variant="label" tone="success">
            {t('store.receipt.ready')}
          </Text>
        </View>
      ) : null}
      <View style={styles.row}>
        <Button label={t('common.media.takePhoto')} variant="outline" icon="camera-outline" onPress={() => void pick('camera')} disabled={uploading || sending} style={styles.flex} />
        <Button label={t('common.media.pickFromGallery')} variant="outline" icon="images-outline" onPress={() => void pick('gallery')} disabled={uploading || sending} style={styles.flex} />
      </View>
      {uploading ? <Text variant="caption">{t('common.media.uploading')}</Text> : null}
      {withReference ? (
        <Input label={`${t('store.receipt.reference')} (${t('common.optional')})`} value={reference} onChangeText={setReference} ltr maxLength={120} autoCapitalize="characters" />
      ) : null}
      <Button label={t('store.receipt.submit')} variant="electric" icon="cloud-upload-outline" disabled={!url} loading={sending} onPress={send} fullWidth />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  done: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, padding: 8 },
  thumb: { width: 48, height: 48, borderRadius: 4 },
});
