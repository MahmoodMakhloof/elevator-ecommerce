/**
 * «تذكرة جديدة»: open a support ticket (POST /support/tickets) with a topic,
 * a subject, details and optional photos (compressed and uploaded as picked).
 * Same flow as the business app and the web /support/new.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  apiErrorMessage,
  Button,
  Chip,
  cabinApi,
  ImageGrid,
  Input,
  Screen,
  Text,
  toast,
  uploadCompressedImage,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { CUSTOMER_SUPPORT_CATEGORIES } from '../../src/features/support/categories';
import { GuestGate } from '../../src/components/GuestGate';
import { pickPhoto } from '../../src/features/support/pickPhoto';

const MAX_PHOTOS = 4;

export default function NewSupportTicketScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const [category, setCategory] = useState<cabinApi.SupportCategory | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; message?: string }>({});

  const addPhoto = async () => {
    if (photos.length >= MAX_PHOTOS) {
      toast.info(t('common.media.maxImages', { max: MAX_PHOTOS }));
      return;
    }
    const picked = await pickPhoto(t('account.support.photoSource'));
    if (!picked) return;
    const index = photos.length;
    setPhotos((p) => [...p, picked.uri]); // local preview while uploading
    setUploading((u) => [...u, index]);
    try {
      const url = await uploadCompressedImage(picked);
      setPhotos((p) => p.map((x) => (x === picked.uri ? url : x)));
    } catch {
      setPhotos((p) => p.filter((x) => x !== picked.uri));
      toast.error(t('common.media.uploadFailed'));
    } finally {
      setUploading((u) => u.filter((i) => i !== index));
    }
  };

  const submit = async () => {
    const next = {
      title: title.trim() ? undefined : t('account.support.subjectRequired'),
      message: message.trim() ? undefined : t('account.support.messageRequired'),
    };
    setErrors(next);
    if (next.title || next.message || busy || uploading.length) return;
    setBusy(true);
    try {
      const ticket = await cabinApi.createTicket({
        title: title.trim().slice(0, cabinApi.SUPPORT_SUBJECT_MAX),
        message: message.trim().slice(0, cabinApi.SUPPORT_MESSAGE_MAX),
        category: category ?? undefined,
        attachments: photos.filter((p) => /^https?:/.test(p)),
      });
      toast.success(t('account.support.created'));
      router.replace({ pathname: '/support/[id]', params: { id: ticket.id } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('account.support.createError')));
    } finally {
      setBusy(false);
    }
  };

  if (!signedIn) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('account.support.newTicket') }} />
        <GuestGate />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      footer={
        <View style={{ padding: theme.spacing.lg }}>
          <Button
            label={t('account.support.submit')}
            variant="electric"
            icon="send"
            fullWidth
            loading={busy}
            disabled={uploading.length > 0}
            onPress={submit}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: t('account.support.newTicket') }} />
      <Text variant="label">{t('account.support.categoryLabel')}</Text>
      <View style={styles.chips}>
        {CUSTOMER_SUPPORT_CATEGORIES.map((c) => (
          <Chip key={c} label={t(`account.support.categories.${c}`)} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />
        ))}
      </View>
      <Input
        label={t('account.support.subjectLabel')}
        placeholder={t('account.support.subjectPlaceholder')}
        value={title}
        onChangeText={setTitle}
        maxLength={cabinApi.SUPPORT_SUBJECT_MAX}
        error={errors.title}
      />
      <Input
        label={t('account.support.messageLabel')}
        placeholder={t('account.support.messagePlaceholder')}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={cabinApi.SUPPORT_MESSAGE_MAX}
        error={errors.message}
      />
      <View style={styles.photos}>
        <Text variant="label">{t('account.support.photos')}</Text>
        <Text variant="caption">{t('account.support.photosHint')}</Text>
        <ImageGrid
          images={photos}
          busyIndexes={uploading}
          onAdd={photos.length < MAX_PHOTOS ? () => void addPhoto() : undefined}
          addLabel={t('account.support.addPhoto')}
          onRemove={(i) => setPhotos((p) => p.filter((_, idx) => idx !== i))}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photos: { gap: 6 },
});
