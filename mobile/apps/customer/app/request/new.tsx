/**
 * OWNER: agent "customer-market" — Create a part request: photos, voice note, quick chips, category, country/region, quantity.
 * Params:
 *   `mode`  — 'camera' | 'gallery' | 'voice': run that input once on open (home shortcuts)
 *   `photo` — optional local uri to add (kept for links that already carry a photo)
 *
 * Guests fill everything; sign-in is asked only on "send". The draft is kept
 * on the device, so it survives the sign-in modal and app restarts, and the
 * request is sent automatically once they are signed in and photos are up.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Input,
  MAX_REQUEST_FILES,
  MAX_REQUEST_IMAGES,
  Screen,
  Text,
  errorMessage,
  pickImages,
  takePhoto,
  toast,
  useI18n,
  useSession,
  useTheme,
  type PickedImage,
  ImageViewer,
} from '@montra/core';
import { useRequireAuth } from '../../src/lib/auth';
import { CategoryPicker } from '../../src/features/market/CategoryPicker';
import { hasContent, newPhotoKey, useRequestDraft } from '../../src/features/market/draft';
import { explainDenied } from '../../src/features/market/permissions';
import { PhotoTiles } from '../../src/features/market/PhotoTiles';
import { PlacePicker } from '../../src/features/market/PlacePicker';
import { QuantityStepper } from '../../src/features/market/QuantityStepper';
import { QuickOptions, SpecsFields, TitleField } from '../../src/features/market/RequestFields';
import { setLastCountry } from '../../src/features/market/storage';
import { effectiveTitle, submitRequest, VoiceUploadError } from '../../src/features/market/submitRequest';
import { usePhotoUploads } from '../../src/features/market/usePhotoUploads';
import { VoiceNoteField } from '../../src/features/market/VoiceNoteField';
import { LinesEditor } from '../../src/features/market/LinesEditor';
import { AttachFiles } from '../../src/features/market/AttachFiles';

type Mode = 'camera' | 'gallery' | 'voice';

export default function RequestNewScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  // `title`/`brand`: «اطلب عروض أسعار من تجار تانيين» from a store item (prefilled request).
  const params = useLocalSearchParams<{ mode?: string; photo?: string; title?: string; brand?: string }>();
  const mode = (['camera', 'gallery', 'voice'] as const).find((m) => m === params.mode) as Mode | undefined;
  const signedIn = useSession((s) => s.status === 'signedIn');
  const requireAuth = useRequireAuth();
  const { draft, ready, update, clear } = useRequestDraft();
  const uploads = usePhotoUploads(draft.photos, update, signedIn);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [countryError, setCountryError] = useState<string | null>(null);
  // Why the last send failed, kept on screen (a toast vanishes); the send button retries.
  const [sendError, setSendError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** "Send" was pressed but we are waiting for sign-in or photo uploads. */
  const [sendWhenReady, setSendWhenReady] = useState(false);
  const modeHandled = useRef(false);

  const addPicked = useCallback(
    (images: PickedImage[]) => {
      update((d) => {
        const room = MAX_REQUEST_IMAGES - d.photos.length;
        if (images.length > room) toast.info(t('common.media.maxImages', { max: MAX_REQUEST_IMAGES }));
        const added = images.slice(0, Math.max(0, room)).map((img) => ({
          key: newPhotoKey(),
          localUri: img.uri,
          width: img.width,
          height: img.height,
        }));
        return { photos: [...d.photos, ...added] };
      });
    },
    [update, t],
  );

  const onCamera = useCallback(async () => {
    try {
      const res = await takePhoto();
      if (res.status === 'denied') explainDenied('camera');
      else if (res.status === 'picked') addPicked(res.images);
    } catch {
      toast.error(t('common.errors.generic'));
    }
  }, [addPicked, t]);

  const onGallery = useCallback(async () => {
    try {
      const res = await pickImages(Math.max(1, MAX_REQUEST_IMAGES - draft.photos.length));
      if (res.status === 'denied') explainDenied('gallery');
      else if (res.status === 'picked') addPicked(res.images);
    } catch {
      toast.error(t('common.errors.generic'));
    }
  }, [addPicked, draft.photos.length, t]);

  // Home shortcuts: act once, after the stored draft is merged (photos append to it).
  useEffect(() => {
    if (!ready || modeHandled.current) return;
    modeHandled.current = true;
    if (typeof params.photo === 'string' && /^(file|content):/.test(params.photo)) addPicked([{ uri: params.photo }]);
    if (typeof params.title === 'string' && params.title.trim()) {
      update({ title: params.title.trim().slice(0, 200), ...(typeof params.brand === 'string' && params.brand.trim() ? { brand: params.brand.trim().slice(0, 100) } : {}) });
    }
    if (mode === 'camera') void onCamera();
    else if (mode === 'gallery') void onGallery();
  }, [ready, mode, params.photo, params.title, params.brand, addPicked, onCamera, onGallery, update]);

  const doSubmit = useCallback(async () => {
    setSendWhenReady(false);
    setSubmitting(true);
    try {
      const created = await submitRequest(draft, t('market.new.autoTitle'));
      void setLastCountry(draft.countryCode);
      clear();
      toast.success(
        created.tradersNotified > 0 ? t('market.new.sent', { count: created.tradersNotified }) : t('market.new.sentNone'),
      );
      router.replace({ pathname: '/request/[id]', params: { id: created.id } });
    } catch (err) {
      const reason = err instanceof VoiceUploadError ? t('market.new.voiceUploadFailed') : `${t('market.new.sendFailed')} ${errorMessage(err, t)}`;
      setSendError(reason);
      toast.error(reason);
    } finally {
      setSubmitting(false);
    }
  }, [draft, clear, t]);

  // Continue a pending "send" once signed in and every photo is uploaded.
  useEffect(() => {
    if (!sendWhenReady || !signedIn || submitting || uploads.pending > 0) return;
    if (uploads.failed > 0) {
      setSendWhenReady(false);
      toast.error(t('market.new.uploadsFailed'));
      return;
    }
    void doSubmit();
  }, [sendWhenReady, signedIn, submitting, uploads.pending, uploads.failed, doSubmit, t]);

  const onSend = () => {
    if (effectiveTitle(draft, t('market.new.autoTitle')).length < 2) {
      setTitleError(t('market.new.titleRequired'));
      return;
    }
    if (!draft.countryCode) {
      setCountryError(t('market.new.countryRequired'));
      return;
    }
    setTitleError(null);
    setCountryError(null);
    setSendError(null);
    if (uploads.failed > 0) {
      toast.error(t('market.new.uploadsFailed'));
      return;
    }
    setSendWhenReady(true);
    if (!requireAuth()) return; // the effect sends after sign-in
    if (uploads.pending > 0) toast.info(t('market.new.waitUploads'));
  };

  const confirmClear = () =>
    Alert.alert(t('market.new.clearDraft'), t('market.new.clearDraftConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('market.new.clearDraft'), style: 'destructive', onPress: clear },
    ]);

  const busy = submitting || (sendWhenReady && signedIn);

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          <Button label={t('market.new.submit')} variant="electric" size="lg" icon="send" fullWidth loading={busy} onPress={onSend} />
          <Text variant="small" center>
            {signedIn ? t('market.new.submitHint') : t('market.new.guestHint')}
          </Text>
        </View>
      }
    >
      <Stack.Screen
        options={{
          title: t('market.screens.newRequest'),
          headerRight: hasContent(draft)
            ? () => (
                <Pressable onPress={confirmClear} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('market.new.clearDraft')} style={styles.headerBtn}>
                  <Text variant="label" tone="danger">
                    {t('market.new.clearDraft')}
                  </Text>
                </Pressable>
              )
            : undefined,
        }}
      />

      <View style={styles.section}>
        <Text variant="subheading">{t('market.new.photosLabel')}</Text>
        <Text variant="caption">{t('market.new.photosHint', { max: MAX_REQUEST_IMAGES })}</Text>
        <PhotoTiles
          photos={draft.photos}
          statusOf={uploads.statusOf}
          onRetry={uploads.retry}
          onRemove={(key) => update((d) => ({ photos: d.photos.filter((p) => p.key !== key) }))}
          onOpen={setViewerIndex}
          onCamera={() => void onCamera()}
          onGallery={() => void onGallery()}
        />
        {draft.photos.length > 0 && !signedIn ? <Text variant="small">{t('market.new.photosAfterSignIn')}</Text> : null}
        {signedIn && uploads.pending > 0 ? <Text variant="small" tone="electric">{t('market.new.photosUploading')}</Text> : null}
        {uploads.failed > 0 ? <Text variant="small" tone="danger">{t('market.new.uploadsFailed')}</Text> : null}
      </View>

      <View style={styles.section}>
        <Text variant="label">{t('market.new.voiceLabel')}</Text>
        <VoiceNoteField uri={draft.voiceUri} onChange={(voiceUri) => update({ voiceUri })} autoStart={ready && mode === 'voice'} />
      </View>

      <TitleField
        value={draft.title}
        error={titleError}
        onChange={(title) => {
          update({ title });
          if (titleError) setTitleError(null);
        }}
      />

      <Input
        label={t('market.new.detailsLabel')}
        placeholder={t('market.new.detailsPlaceholder')}
        value={draft.description}
        onChangeText={(description) => update({ description })}
        multiline
        maxLength={4000}
      />

      <QuickOptions draft={draft} update={update} />
      <CategoryPicker value={draft.categoryId} onChange={(categoryId) => update({ categoryId })} />
      <QuantityStepper value={draft.quantity} onChange={(quantity) => update({ quantity })} />
      <SpecsFields draft={draft} update={update} />
      <LinesEditor lines={draft.lines} onChange={(lines) => update({ lines })} />
      <AttachFiles value={draft.files} onChange={(files) => update({ files })} max={MAX_REQUEST_FILES} beforePick={() => requireAuth()} />

      <View style={[styles.section, styles.place, { borderTopColor: theme.colors.border }]}>
        <Text variant="subheading">{t('market.new.placeLabel')}</Text>
        <PlacePicker
          value={{ countryCode: draft.countryCode, regionId: draft.regionId, city: draft.city }}
          onChange={(p) => { update(p); setCountryError(null); }}
          canPreselect={ready}
        />
        {countryError ? <Text variant="caption" tone="danger" accessibilityRole="alert">{countryError}</Text> : null}
        {sendError ? <Text variant="caption" tone="danger" accessibilityRole="alert">{sendError}</Text> : null}
      </View>

      <ImageViewer images={draft.photos.map((p) => p.localUri)} index={viewerIndex} onClose={() => setViewerIndex(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  place: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  footer: { gap: 6 },
  headerBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
});
