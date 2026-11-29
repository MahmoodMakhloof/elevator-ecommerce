import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import {
  Button,
  Icon,
  Input,
  Text,
  compressImage,
  pickImages,
  projectsApi,
  takePhoto,
  toast,
  useI18n,
  useTheme,
  apiErrorMessage,
  type PickResult,
} from '@montra/core';

/**
 * Transfer proof: a photo of the receipt plus the transfer reference.
 * The photo is compressed with document settings (small print stays legible)
 * and sent to POST /upload/receipt, the only URL shape the deposit / fee /
 * invoice endpoints accept. The caller submits the pair to its own endpoint.
 */
export function ReceiptForm({
  referenceRequired = false,
  onSubmit,
  submitLabel,
  rejectedReason,
}: {
  referenceRequired?: boolean;
  onSubmit: (input: { receiptUrl: string; reference: string }) => Promise<void>;
  submitLabel?: string;
  /** Shown when finance refused the previous receipt. */
  rejectedReason?: string | null;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [preview, setPreview] = useState<string | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [reference, setReference] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handlePick = async (res: PickResult) => {
    if (res.status === 'denied') {
      toast.error(t('common.media.permissionGallery'));
      return;
    }
    if (res.status !== 'picked') return;
    const picked = res.images[0];
    setPreview(picked.uri);
    setReceiptUrl(null);
    setUploading(true);
    try {
      const file = await compressImage(picked, 'document');
      const { url } = await projectsApi.uploadReceipt(file);
      setReceiptUrl(url);
    } catch (err) {
      setPreview(null);
      toast.error(apiErrorMessage(err, t('common.media.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  const choose = () =>
    Alert.alert(t('projects.payment.receiptPhoto'), undefined, [
      { text: t('common.media.takePhoto'), onPress: () => void takePhoto().then(handlePick) },
      { text: t('common.media.pickFromGallery'), onPress: () => void pickImages(1).then(handlePick) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);

  const ref = reference.trim();
  const canSubmit = !!receiptUrl && !uploading && (!referenceRequired || ref.length > 0);

  const submit = async () => {
    if (!receiptUrl) return;
    setSubmitting(true);
    try {
      await onSubmit({ receiptUrl, reference: ref });
      toast.success(t('projects.payment.receiptSent'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.payment.receiptFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ gap: theme.spacing.md }}>
      {rejectedReason ? (
        <View style={[styles.alert, { backgroundColor: c.dangerSoft, borderRadius: theme.radius.md }]}>
          <Icon name="alert-circle" size={18} color={c.danger} />
          <Text variant="caption" tone="danger" style={{ flex: 1 }}>
            {t('projects.payment.receiptRejected', { reason: rejectedReason })}
          </Text>
        </View>
      ) : null}
      <Pressable
        onPress={choose}
        disabled={uploading || submitting}
        accessibilityRole="button"
        accessibilityLabel={preview ? t('projects.payment.changeReceipt') : t('projects.payment.addReceipt')}
        style={[styles.drop, { borderColor: c.borderStrong, borderRadius: theme.radius.md, backgroundColor: c.card }]}
      >
        {preview ? (
          <Image source={{ uri: preview }} style={styles.preview} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <>
            <Icon name="receipt-outline" size={28} color={c.primary} />
            <Text variant="label" tone="primary">
              {t('projects.payment.addReceipt')}
            </Text>
          </>
        )}
        {uploading ? <Text variant="caption">{t('common.media.uploading')}</Text> : null}
      </Pressable>
      <Input
        label={referenceRequired ? t('projects.payment.reference') : `${t('projects.payment.reference')} (${t('common.optional')})`}
        hint={t('projects.payment.referenceHint')}
        value={reference}
        onChangeText={setReference}
        maxLength={120}
        ltr
        autoCapitalize="characters"
      />
      <Button
        label={submitLabel ?? t('projects.payment.submitReceipt')}
        variant="electric"
        icon="cloud-upload-outline"
        onPress={submit}
        loading={submitting}
        disabled={!canSubmit}
        fullWidth
      />
    </View>
  );
}

const styles = StyleSheet.create({
  alert: { flexDirection: 'row', gap: 8, padding: 10, alignItems: 'flex-start' },
  drop: { borderWidth: 1, borderStyle: 'dashed', minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' },
  preview: { width: '100%', height: 180 },
});
