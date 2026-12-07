/**
 * OWNER: agent "business-factory-shared" — Open a support ticket with optional photos.
 * Topic chips instead of a dropdown (minimal typing). Photos are compressed and
 * uploaded one by one as they are picked, so "send" only posts the JSON and a
 * weak network cannot lose the typed text to a slow multi-photo upload.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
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
  useTheme,
  type TicketRef,
} from '@montra/core';
import { pickPhoto } from '../../../src/features/shared/pickPhoto';
import { TicketRefChip, isTicketRefType } from '../../../src/features/shared/TicketRef';

const MAX_PHOTOS = 4;

export default function NewSupportTicketScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  // v10: `refType` + `refId` (+ `refLabel`) when opened from a record's page → sent as `ref`.
  const params = useLocalSearchParams<{ refType?: string; refId?: string; refLabel?: string }>();
  const [ref, setRef] = useState<TicketRef | null>(
    isTicketRefType(params.refType) && params.refId ? { type: params.refType, id: String(params.refId) } : null,
  );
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
    const picked = await pickPhoto(t('shared.support.photoSource'));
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
      title: title.trim() ? undefined : t('shared.support.subjectRequired'),
      message: message.trim() ? undefined : t('shared.support.messageRequired'),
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
        ref: ref ?? undefined,
      });
      toast.success(t('shared.support.created'));
      router.replace({ pathname: '/account/support/[id]', params: { id: ticket.id } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('shared.support.createError')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      scroll
      footer={
        <View style={{ padding: theme.spacing.lg }}>
          <Button
            label={t('shared.support.submit')}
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
      <Stack.Screen options={{ title: t('shared.screens.newTicket') }} />
      {ref ? <TicketRefChip label={params.refLabel ? String(params.refLabel) : t(`seller.support.refType.${ref.type}`)} onRemove={() => setRef(null)} /> : null}
      <Text variant="label">{t('shared.support.categoryLabel')}</Text>
      <View style={styles.chips}>
        {cabinApi.SUPPORT_CATEGORIES.map((c) => (
          <Chip key={c} label={t(`shared.support.categories.${c}`)} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />
        ))}
      </View>
      <Input
        label={t('shared.support.subjectLabel')}
        placeholder={t('shared.support.subjectPlaceholder')}
        value={title}
        onChangeText={setTitle}
        maxLength={cabinApi.SUPPORT_SUBJECT_MAX}
        error={errors.title}
      />
      <Input
        label={t('shared.support.messageLabel')}
        placeholder={t('shared.support.messagePlaceholder')}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={cabinApi.SUPPORT_MESSAGE_MAX}
        error={errors.message}
      />
      <View style={styles.photos}>
        <Text variant="label">{t('shared.support.photos')}</Text>
        <Text variant="caption">{t('shared.support.photosHint')}</Text>
        <ImageGrid
          images={photos}
          busyIndexes={uploading}
          onAdd={photos.length < MAX_PHOTOS ? () => void addPhoto() : undefined}
          addLabel={t('shared.support.addPhoto')}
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
