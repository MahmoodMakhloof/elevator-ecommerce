/**
 * One verification document: label, thumbnail once taken, and a large
 * "add / change" target. Taking the photo asks camera-or-gallery; the file
 * is compressed with document settings (small print stays legible) and
 * uploaded privately right away.
 */

import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import {
  Icon,
  Text,
  compressImage,
  errorMessage,
  getT,
  pickImages,
  takePhoto,
  toast,
  uploadsApi,
  useI18n,
  useTheme,
  type PickedImage,
} from '@montra/core';
import { explainDenied } from '../market/permissions';

export interface DocState {
  url?: string;
  localUri?: string;
  uploading?: boolean;
}

/** Asks for a source and returns one picked image, or null. */
function chooseImage(): Promise<PickedImage | null> {
  const t = getT();
  return new Promise((resolve) => {
    const run = async (fn: () => ReturnType<typeof takePhoto>, kind: 'camera' | 'gallery') => {
      try {
        const res = await fn();
        if (res.status === 'denied') explainDenied(kind);
        resolve(res.status === 'picked' ? res.images[0] ?? null : null);
      } catch {
        resolve(null);
      }
    };
    Alert.alert(t('common.media.addPhoto'), undefined, [
      { text: t('common.media.takePhoto'), onPress: () => void run(takePhoto, 'camera') },
      { text: t('common.media.pickFromGallery'), onPress: () => void run(() => pickImages(1), 'gallery') },
      { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) });
  });
}

async function uploadDoc(picked: PickedImage): Promise<{ url: string; localUri: string }> {
  const file = await compressImage(picked, 'document');
  const { url } = await uploadsApi.uploadVerificationDoc(file);
  return { url, localUri: file.uri };
}

interface Props {
  label: string;
  state: DocState | undefined;
  onChange: (s: DocState | undefined) => void;
  optional?: boolean;
}

export function DocumentRow({ label, state, onChange, optional }: Props) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const done = !!state?.url;

  const press = async () => {
    if (state?.uploading) return;
    const prev = state;
    const picked = await chooseImage();
    if (!picked) return;
    // Only now show progress: choosing the source is not "uploading".
    onChange({ ...prev, uploading: true });
    try {
      onChange(await uploadDoc(picked));
    } catch (err) {
      onChange(prev ? { ...prev, uploading: false } : undefined);
      toast.error(`${t('market.verification.uploadFailed')} ${errorMessage(err, t)}`);
    }
  };

  const status = state?.uploading ? t('market.verification.uploading') : done ? t('market.verification.uploaded') : t('market.verification.missing');

  return (
    <Pressable
      onPress={() => void press()}
      accessibilityRole="button"
      accessibilityLabel={t('market.verification.docA11y', { doc: label, status })}
      accessibilityState={{ busy: !!state?.uploading }}
      style={({ pressed }) => [
        styles.row,
        {
          borderColor: done ? c.success : c.border,
          borderRadius: theme.radius.md,
          backgroundColor: pressed ? c.muted : c.card,
        },
      ]}
    >
      {state?.localUri ? (
        <Image source={{ uri: state.localUri }} style={[styles.thumb, { borderRadius: theme.radius.sm, backgroundColor: c.muted }]} contentFit="cover" />
      ) : (
        <View style={[styles.thumb, styles.center, { borderRadius: theme.radius.sm, backgroundColor: c.accent }]}>
          <Icon name="document-outline" size={22} color={c.accentText} />
        </View>
      )}
      <View style={styles.flex}>
        <Text variant="body">{label}</Text>
        <Text variant="small" tone={done ? 'success' : optional ? 'muted' : 'default'}>
          {optional && !done ? t('common.optional') : status}
        </Text>
      </View>
      {state?.uploading ? (
        <ActivityIndicator color={c.electric} />
      ) : (
        <View style={styles.action}>
          <Icon name={done ? 'checkmark-circle' : 'camera-outline'} size={22} color={done ? c.success : c.primary} />
          <Text variant="label" tone={done ? 'success' : 'primary'}>
            {done ? t('market.verification.replace') : t('market.verification.add')}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, padding: 10, minHeight: 64 },
  thumb: { width: 48, height: 48 },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  action: { alignItems: 'center', gap: 2, minWidth: 48 },
});
