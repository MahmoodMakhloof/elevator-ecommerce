/**
 * One verification document: label, thumbnail once taken, and a large
 * "add / change" target. Taking the photo asks camera-or-gallery; the file
 * is compressed with document settings (small print stays legible) and
 * uploaded privately right away.
 */

import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import {
  Badge,
  Icon,
  Text,
  elevation,
  compressImage,
  errorMessage,
  getT,
  pickImages,
  takePhoto,
  toast,
  uploadsApi,
  useI18n,
  useTheme,
  type IconName,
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
  /** One line under the label (what a good photo shows). */
  hint?: string;
  icon?: IconName;
  state: DocState | undefined;
  onChange: (s: DocState | undefined) => void;
  optional?: boolean;
}

/**
 * A-Verify row: 44 px icon tile (the photo once taken), label + one hint line,
 * and «رفع» / «تم الرفع». Uploaded rows carry the 2 px action border instead of
 * the shadow (premium ق٢: border OR shadow).
 */
export function DocumentRow({ label, hint, icon = 'document-text-outline', state, onChange, optional }: Props) {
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
  const sub = hint ?? (optional ? t('common.optional') : status);

  return (
    <Pressable
      onPress={() => void press()}
      accessibilityRole="button"
      accessibilityLabel={t('market.verification.docA11y', { doc: label, status })}
      accessibilityHint={hint}
      accessibilityState={{ busy: !!state?.uploading }}
      style={({ pressed }) => [
        styles.row,
        {
          borderRadius: theme.radius.lg,
          backgroundColor: pressed ? c.background : c.card,
          borderColor: done ? c.action : 'transparent',
          borderWidth: done ? 2 : 0,
          // Keep the outer size identical in both states.
          paddingVertical: done ? 10 : 12,
          paddingHorizontal: done ? 14 : 16,
        },
        done ? null : elevation(1),
      ]}
    >
      {state?.localUri ? (
        <Image source={{ uri: state.localUri }} style={[styles.thumb, { borderRadius: theme.radius.md, backgroundColor: c.muted }]} contentFit="cover" transition={200} />
      ) : (
        <View style={[styles.thumb, styles.center, { borderRadius: theme.radius.md, backgroundColor: done ? c.actionSoft : c.muted }]}>
          <Icon name={icon} size={22} color={done ? c.actionText : c.textMuted} />
        </View>
      )}
      <View style={styles.flex}>
        <Text variant="label" style={styles.title}>
          {label}
        </Text>
        <Text variant="small" tone="muted">
          {sub}
        </Text>
      </View>
      {state?.uploading ? (
        <ActivityIndicator color={c.action} />
      ) : done ? (
        <Badge label={t('market.verification.uploaded')} tone="success" />
      ) : (
        <Text variant="label" tone="link" style={styles.action}>
          {t('onboarding.verify.upload')}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68 },
  thumb: { width: 44, height: 44 },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 4 },
  title: { fontSize: 14 },
  action: { fontSize: 13, minWidth: 44, textAlign: 'center' },
});
