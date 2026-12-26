/**
 * OWNER: agent "customer-market" — T-Request «طلب سعر سريع»: the photo stage is the
 * hero (camera first), then the voice note, an optional part name (the photo and
 * voice are enough), condition and quantity chips, and «أرسل لتجار <المكان>».
 * Everything else the request supports (details, agent/installation, category,
 * specs, extra lines, files) stays one tap away under «تفاصيل أكثر»; the place
 * is always visible because the button names it.
 * Params:
 *   `mode`  — 'camera' | 'gallery' | 'voice': run that input once on open (home shortcuts)
 *   `photo` — optional local uri to add (kept for links that already carry a photo)
 *
 *   `from=item` + `storeItemId` (+ title, brand, categoryId, quantity, photoUrl) — v11 decision 4:
 *           a request for that catalog item. Its name and catalog photo are LOCKED and shown as a
 *           catalog card («من كتالوج مونترا»), not as an editable title or a gallery photo; the
 *           note, extra photos, voice, quantity and condition stay editable. «اطلب قطعة أخرى»
 *           unlinks it (a free request).
 *
 * Guests fill everything; sign-in is asked only on "send". The draft is kept
 * on the device, so it survives the sign-in modal and app restarts, and the
 * request is sent automatically once they are signed in and photos are up.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  Chip,
  Icon,
  Input,
  MAX_REQUEST_FILES,
  MAX_REQUEST_IMAGES,
  Modal,
  Rise,
  Screen,
  Text,
  errorMessage,
  isSignedIn,
  localizedName,
  pickImages,
  pilotApi,
  takePhoto,
  toast,
  useCountries,
  useI18n,
  useRegions,
  useSession,
  useTheme,
  type PickedImage,
  ImageViewer,
  useMarketCopy,
} from '@montra/core';
import { useRequireAuth } from '../../src/lib/auth';
import { CategoryPicker } from '../../src/features/market/CategoryPicker';
import { EMPTY_DRAFT, hasContent, newPhotoKey, useRequestDraft } from '../../src/features/market/draft';
import { readItemPrefill } from '../../src/features/market/itemRequest';
import { explainDenied } from '../../src/features/market/permissions';
import { PhotoStage } from '../../src/features/market/PhotoStage';
import { looksLikeContact } from '../../src/features/market/contactHint';
import { PlacePicker } from '../../src/features/market/PlacePicker';
import { WaitlistCard } from '../../src/features/pilot/WaitlistCard';
import { QuantityStepper } from '../../src/features/market/QuantityStepper';
import { PhotoStrip } from '../../src/features/store/quote/PhotoStrip';
import { NeedInstallLink, SpecsFields } from '../../src/features/market/RequestFields';
import { setLastCountry } from '../../src/features/market/storage';
import { effectiveTitle, submitRequest, VoiceUploadError } from '../../src/features/market/submitRequest';
import { usePhotoUploads } from '../../src/features/market/usePhotoUploads';
import { useScreenFocused } from '../../src/features/market/useScreenFocused';
import { VoiceNoteField } from '../../src/features/market/VoiceNoteField';
import { WhatsAppAsk } from '../../src/features/market/WhatsAppAsk';
import { CatalogCard } from '../../src/features/market/CatalogCard';
import { LinesEditor } from '../../src/features/market/LinesEditor';
import { AttachFiles } from '../../src/features/market/AttachFiles';

type Mode = 'camera' | 'gallery' | 'voice';

export default function RequestNewScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  // `title`/`brand`: a prefilled free request (older links).
  // `from=item` + `storeItemId` (+ categoryId, quantity, photoUrl): a store item's «اطلب عرض سعر»
  // starts a catalog-linked request for that item (src/features/market/itemRequest).
  const params = useLocalSearchParams<{
    mode?: string;
    photo?: string;
    title?: string;
    brand?: string;
    from?: string;
    storeItemId?: string;
    categoryId?: string;
    quantity?: string;
    photoUrl?: string;
    /** From a fault-code screen: the model + code note (description). */
    note?: string;
  }>();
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
  // The pilot refused the area (PILOT_OUT_OF_AREA): the waitlist card replaces the error.
  const [outOfArea, setOutOfArea] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** "Send" was pressed but we are waiting for sign-in or photo uploads. */
  const [sendWhenReady, setSendWhenReady] = useState(false);
  const modeHandled = useRef(false);
  // The sign-in modal stacks over this screen and stays up through A-Profile/A-Verify after
  // the session flips to signedIn; sending (router.replace) then would swap the modal away.
  // So the pending send only runs while this screen is focused, i.e. after the modal closed.
  const focused = useScreenFocused();
  const [moreOpen, setMoreOpen] = useState(false);
  const [qtyOpen, setQtyOpen] = useState(false);
  const user = useSession((s) => s.user);
  const { locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const countries = useCountries(false);
  const regions = useRegions(draft.countryCode || null);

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
    const pre = readItemPrefill(params);
    if (pre) {
      // A request for this catalog item: a fresh draft (the delivery place is kept; the
      // account's country fills it when none was chosen before). The catalog identity is
      // locked in `catalog` (card), never put in the title field or the photo gallery.
      update((d) => ({
        ...EMPTY_DRAFT,
        countryCode: d.countryCode || user?.countryCode || '',
        regionId: d.countryCode ? d.regionId : '',
        city: d.countryCode ? d.city : '',
        quantity: pre.quantity,
        catalog: { storeItemId: pre.storeItemId, name: pre.title, image: pre.photo, categoryId: pre.categoryId, brand: pre.brand },
      }));
    } else if (params.from === 'fault' && typeof params.title === 'string' && params.title.trim()) {
      // A fault-code screen («اطلب القطعة»): part, board brand, category and a note naming
      // the model and code, all editable (app/fault-codes/[brand]/[model]/[code].tsx).
      update({
        title: params.title.trim().slice(0, 200),
        ...(typeof params.brand === 'string' && params.brand.trim() ? { brand: params.brand.trim().slice(0, 100) } : {}),
        ...(typeof params.categoryId === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(params.categoryId) ? { categoryId: params.categoryId } : {}),
        ...(typeof params.note === 'string' && params.note.trim() ? { description: params.note.trim().slice(0, 500) } : {}),
      });
    } else if (typeof params.title === 'string' && params.title.trim()) {
      update({ title: params.title.trim().slice(0, 200), ...(typeof params.brand === 'string' && params.brand.trim() ? { brand: params.brand.trim().slice(0, 100) } : {}) });
    }
    if (mode === 'camera') void onCamera();
    else if (mode === 'gallery') void onGallery();
  }, [ready, mode, params, user?.countryCode, addPicked, onCamera, onGallery, update]);

  const doSubmit = useCallback(async () => {
    setSendWhenReady(false);
    setSubmitting(true);
    setOutOfArea(null);
    try {
      const created = await submitRequest(draft, t('market.new.autoTitle'));
      void setLastCountry(draft.countryCode);
      clear();
      toast.success(
        created.tradersNotified > 0 ? mt('market.new.sent', { count: created.tradersNotified }) : mt('market.new.sentNone'),
      );
      // `sent`: the real reach (tradersNotified) for the waiting state's motion.
      router.replace({ pathname: '/request/[id]', params: { id: created.id, sent: String(Math.max(0, created.tradersNotified || 0)) } });
    } catch (err) {
      if (!(err instanceof VoiceUploadError) && pilotApi.pilotRefusalCode(err) === 'PILOT_OUT_OF_AREA') {
        setSendError(null);
        setOutOfArea(pilotApi.pilotRefusalMessage(err));
        return;
      }
      const reason = err instanceof VoiceUploadError ? t('market.new.voiceUploadFailed') : `${t('market.new.sendFailed')} ${errorMessage(err, t)}`;
      setSendError(reason);
      toast.error(reason);
    } finally {
      setSubmitting(false);
    }
  }, [draft, clear, t]);

  // Back from the sign-in without an account: the pending "send" is dropped, so signing in later
  // (to attach a file, say) does not send the request on its own.
  useFocusEffect(
    useCallback(() => {
      if (!isSignedIn()) setSendWhenReady(false);
    }, []),
  );

  // Continue a pending "send" once signed in and every photo is uploaded.
  useEffect(() => {
    if (!sendWhenReady || !signedIn || !focused || submitting || uploads.pending > 0) return;
    if (uploads.failed > 0) {
      setSendWhenReady(false);
      toast.error(t('market.new.uploadsFailed'));
      return;
    }
    void doSubmit();
  }, [sendWhenReady, signedIn, focused, submitting, uploads.pending, uploads.failed, doSubmit, t]);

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

  const catalog = draft.catalog ?? null;
  const busy = submitting || (sendWhenReady && signedIn);
  const hasMedia = draft.photos.length > 0 || !!draft.voiceUri;
  // «أرسل لتجار القاهرة»: the region, else the city, else the country the request goes to.
  const country = countries.data?.find((x) => x.code === draft.countryCode) ?? null;
  const region = regions.data?.find((r) => r.id === draft.regionId) ?? null;
  const placeName = region ? localizedName(region, locale) : draft.city.trim() || (country ? localizedName(country, locale) : '');
  const sendLabel = placeName ? mt('journey.request.sendTo', { place: placeName }) : mt('market.new.submit');
  const extras = [draft.description.trim(), draft.categoryId, draft.brand.trim(), draft.horsepower, draft.speed, draft.agentOnly, draft.lines.length, draft.files.length].filter(Boolean).length;

  const removePhoto = (key: string) => update((d) => ({ photos: d.photos.filter((p) => p.key !== key) }));
  const condition = (
    <View style={styles.chipsRow} accessibilityRole="radiogroup">
      <Chip label={t('journey.request.conditionNew')} selected={!draft.acceptUsed} onPress={() => update({ acceptUsed: false })} />
      <Chip label={t('journey.request.conditionUsed')} selected={!!draft.acceptUsed} onPress={() => update({ acceptUsed: true })} />
    </View>
  );

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          <Button label={sendLabel} size="lg" fullWidth loading={busy} onPress={onSend} />
          <Text variant="small" tone="muted" center>
            {user?.proType ? mt('journey.request.proHint') : signedIn ? mt('market.new.submitHint') : t('market.new.guestHint')}
          </Text>
          {signedIn ? null : <WhatsAppAsk parts={[{ name: catalog?.name || draft.title, quantity: draft.quantity, itemId: catalog?.storeItemId }]} />}
        </View>
      }
    >
      <Stack.Screen
        options={{
          title: t('journey.request.title'),
          headerRight: () => (
            <Text variant="small" tone="muted" style={styles.headerHint}>
              {t('journey.request.duration')}
            </Text>
          ),
        }}
      />

      {catalog ? (
        // The chosen product and all that is asked about it, in one card (the same as a line of the quote list).
        <Rise>
          <Card style={styles.product}>
            <CatalogCard
              name={catalog.name}
              image={catalog.image}
              itemKey={catalog.storeItemId}
              onUnlink={() => update({ catalog: null, note: '', title: '', categoryId: '', brand: '' })}
            />
            {condition}
            <QuantityStepper value={draft.quantity} onChange={(quantity) => update({ quantity })} />
            <Input
              label={t('market.catalog.noteLabel')}
              placeholder={t('market.catalog.notePlaceholder')}
              hint={looksLikeContact(draft.note ?? '') ? mt('market.new.contactHint') : undefined}
              value={draft.note ?? ''}
              maxLength={2000}
              multiline
              onChangeText={(note) => update({ note })}
            />
            <PhotoStrip
              photos={draft.photos}
              max={MAX_REQUEST_IMAGES}
              label={t('market.catalog.extraPhotos')}
              statusOf={uploads.statusOf}
              onRetry={uploads.retry}
              onRemove={removePhoto}
              onCamera={() => void onCamera()}
              onGallery={() => void onGallery()}
            />
          </Card>
        </Rise>
      ) : (
        <Rise>
          <PhotoStage
            photos={draft.photos}
            statusOf={uploads.statusOf}
            onRetry={uploads.retry}
            onRemove={removePhoto}
            onOpen={setViewerIndex}
            onCamera={() => void onCamera()}
            onGallery={() => void onGallery()}
          />
        </Rise>
      )}
      {draft.photos.length > 0 && !signedIn ? <Text variant="small" tone="muted">{t('market.new.photosAfterSignIn')}</Text> : null}
      {signedIn && uploads.pending > 0 ? <Text variant="small" tone="link">{t('market.new.photosUploading')}</Text> : null}
      {uploads.failed > 0 ? <Text variant="small" tone="danger" accessibilityRole="alert">{t('market.new.uploadsFailed')}</Text> : null}

      <Rise index={1}>
        <VoiceNoteField uri={draft.voiceUri} onChange={(voiceUri) => update({ voiceUri })} autoStart={ready && mode === 'voice'} />
      </Rise>

      {catalog ? null : (
      <View style={styles.section}>
        <Input
          label={t('journey.request.nameLabel')}
          hint={looksLikeContact(draft.title) ? mt('market.new.contactHint') : hasMedia ? t('journey.request.nameOptional') : t('market.new.titleHint')}
          placeholder={t('market.new.titlePlaceholder')}
          value={draft.title}
          maxLength={200}
          error={titleError}
          returnKeyType="done"
          onChangeText={(title) => {
            update({ title });
            if (titleError) setTitleError(null);
          }}
        />
        {!draft.title.trim() ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
            {SUGGESTIONS.map((k) => {
              const label = t(`market.new.suggestions.${k}`);
              return <Chip key={k} label={label} onPress={() => update({ title: label })} />;
            })}
          </ScrollView>
        ) : null}
      </View>
      )}

      {catalog ? null : (
        // Condition is the radio group; the quantity chip opens a stepper, so it sits outside it.
        <View style={styles.chipsWrap}>
          {condition}
          <Chip label={t('journey.request.quantity', { count: draft.quantity })} icon="layers-outline" onPress={() => setQtyOpen(true)} />
        </View>
      )}
      {draft.acceptUsed ? <Text variant="small" tone="muted">{t('market.new.acceptUsedHint')}</Text> : null}

      <View style={styles.section}>
        <Text variant="label">{t('market.new.placeLabel')}</Text>
        <PlacePicker
          value={{ countryCode: draft.countryCode, regionId: draft.regionId, city: draft.city }}
          onChange={(p) => { update(p); setCountryError(null); }}
          canPreselect={ready}
        />
        {countryError ? <Text variant="caption" tone="danger" accessibilityRole="alert">{countryError}</Text> : null}
      </View>

      <Pressable
        onPress={() => setMoreOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: moreOpen }}
        style={[styles.more, { borderTopColor: theme.colors.divider }]}
      >
        <View style={styles.flex}>
          <Text variant="label">{t('journey.request.more')}</Text>
          <Text variant="small" tone="muted">
            {extras ? t('journey.request.moreCount', { count: extras }) : t('journey.request.moreHint')}
          </Text>
        </View>
        <Icon name={moreOpen ? 'chevron-up' : 'chevron-down'} size={20} color={theme.colors.textMuted} />
      </Pressable>

      {moreOpen ? (
        <View style={styles.section}>
          {catalog ? null : (
          <Input
            label={t('market.new.detailsLabel')}
            placeholder={t('market.new.detailsPlaceholder')}
            value={draft.description}
            onChangeText={(description) => update({ description })}
            multiline
            maxLength={4000}
          />
          )}
          <View style={styles.chipsWrap}>
            <Chip label={t('market.new.agentOnly')} icon="shield-checkmark-outline" selected={draft.agentOnly} onPress={() => update({ agentOnly: !draft.agentOnly })} />
          </View>
          <NeedInstallLink />
          {/* Catalog-linked: the category comes from the catalog, more parts go through the cart. */}
          {catalog ? null : <CategoryPicker value={draft.categoryId} onChange={(categoryId) => update({ categoryId })} />}
          <SpecsFields draft={draft} update={update} />
          {catalog ? null : <LinesEditor lines={draft.lines} onChange={(lines) => update({ lines })} />}
          <AttachFiles value={draft.files} onChange={(files) => update({ files })} max={MAX_REQUEST_FILES} beforePick={() => requireAuth()} />
          {hasContent(draft) ? (
            <Button label={t('market.new.clearDraft')} variant="ghost" icon="trash-outline" onPress={confirmClear} />
          ) : null}
        </View>
      ) : null}

      {outOfArea !== null ? <WaitlistCard countryCode={draft.countryCode} regionId={draft.regionId || null} city={draft.city.trim() || null} section="market" message={outOfArea || undefined} /> : null}
      {sendError ? <Text variant="caption" tone="danger" accessibilityRole="alert">{sendError}</Text> : null}

      <Modal visible={qtyOpen} onClose={() => setQtyOpen(false)} title={t('market.new.quantityLabel')} scroll={false}
        footer={<Button label={t('common.done')} fullWidth onPress={() => setQtyOpen(false)} />}>
        <QuantityStepper value={draft.quantity} onChange={(quantity) => update({ quantity })} />
      </Modal>

      <ImageViewer images={draft.photos.map((p) => p.localUri)} index={viewerIndex} onClose={() => setViewerIndex(null)} />
    </Screen>
  );
}

const SUGGESTIONS = ['controller', 'machine', 'inverter', 'door', 'ropes', 'buttons', 'limitSwitch', 'brake'] as const;

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  section: { gap: 8 },
  chips: { gap: 8, paddingVertical: 4 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipsRow: { flexDirection: 'row', gap: 8 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderTopWidth: 1, paddingTop: 12 },
  footer: { gap: 8 },
  product: { gap: 12 },
  headerHint: { paddingHorizontal: 8 },
});
