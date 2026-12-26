/**
 * OWNER: agent "customer-store" — v11 batch quote request «طلب عرض سعر».
 *
 * The cart's «اطلب عروض أسعار» lines (quote-only items and priced items the
 * customer moved there) go out as ONE request: POST /market/requests/batch.
 * Every line becomes its own part request (one `batchId`), dispatched to its
 * category's traders; the daily limit counts the batch once; ≤ 20 items.
 *
 * Decision 4: a cart line is catalog-linked — name, catalog photo and category
 * are LOCKED (catalog card, sent as `storeItemId`). Editable per line: quantity
 * (the cart line's), condition (جديد / جديد أو مستعمل), a note, extra photos.
 * «+ أضف قطعة أخرى» adds a free item (editable title, photos, note).
 * Shared by the whole request: the voice note and the delivery place.
 *
 * Guests fill everything; sign-in is asked on "send", which then continues by
 * itself once signed in and every photo is uploaded (as request/new). After
 * success the sent cart lines leave the cart and the batch detail opens.
 * Replaces the retired cart → /quote-requests/to-market screen.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useFocusEffect } from 'expo-router';
import {
  Button,
  Card,
  Chip,
  DetailSkeleton,
  EmptyState,
  Input,
  MAX_BATCH_ITEMS,
  MAX_BATCH_QUANTITY,
  Rise,
  Screen,
  Text,
  errorMessage,
  isSignedIn,
  localizedName,
  marketApi,
  pickImages,
  takePhoto,
  toast,
  uploadRequestVoice,
  useCountries,
  useI18n,
  useRegions,
  useSession,
  type PickedImage,
  useMarketCopy,
} from '@montra/core';
import { quoteLines, useCart } from '../../src/features/store/cart/cartStore';
import { productName } from '../../src/features/store/lib/format';
import { QuantityStepper } from '../../src/features/store/components/QuantityStepper';
import { useRequireAuth } from '../../src/lib/auth';
import { CatalogCard } from '../../src/features/market/CatalogCard';
import { PlacePicker } from '../../src/features/market/PlacePicker';
import { VoiceNoteField } from '../../src/features/market/VoiceNoteField';
import { WhatsAppAsk } from '../../src/features/market/WhatsAppAsk';
import { explainDenied } from '../../src/features/market/permissions';
import { setLastCountry } from '../../src/features/market/storage';
import { usePhotoUploads } from '../../src/features/market/usePhotoUploads';
import { useScreenFocused } from '../../src/features/market/useScreenFocused';
import { looksLikeContact } from '../../src/features/market/contactHint';
import { PhotoStrip } from '../../src/features/store/quote/PhotoStrip';
import {
  buildBatchItems,
  extrasOf,
  freeItemValid,
  MAX_PHOTOS_PER_ITEM,
  newKey,
  photosOf,
  useBatchDraft,
  type BatchDraft,
  type Condition,
  type FreeItem,
} from '../../src/features/store/quote/batchDraft';

export default function ShopBatchQuoteScreen() {
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const requireAuth = useRequireAuth();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const user = useSession((s) => s.user);
  const allLines = useCart((s) => s.lines);
  const hydrated = useCart((s) => s.hydrated);
  const lines = useMemo(() => quoteLines(allLines), [allLines]);
  const { draft, ready, update, clear } = useBatchDraft();
  const uploads = usePhotoUploads(draft.photos, update, signedIn);
  const focused = useScreenFocused();
  const countries = useCountries(false);
  const regions = useRegions(draft.countryCode || null);
  const [sendWhenReady, setSendWhenReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [countryError, setCountryError] = useState<string | null>(null);
  const [showInvalid, setShowInvalid] = useState(false);

  useEffect(() => {
    void useCart.getState().hydrate();
  }, []);

  // The account's country fills the place when none was chosen before.
  useEffect(() => {
    if (ready && !draft.countryCode && user?.countryCode) update({ countryCode: user.countryCode });
  }, [ready, draft.countryCode, user?.countryCode, update]);

  const itemCount = lines.length + draft.free.length;
  const tooMany = itemCount > MAX_BATCH_ITEMS;
  const invalidFree = draft.free.filter((f) => !freeItemValid(draft, f)).map((f) => f.key);

  const addPhotos = useCallback(
    (owner: string, images: PickedImage[]) =>
      update((d: BatchDraft) => {
        const room = MAX_PHOTOS_PER_ITEM - photosOf(d, owner).length;
        if (images.length > room) toast.info(t('common.media.maxImages', { max: MAX_PHOTOS_PER_ITEM }));
        const added = images.slice(0, Math.max(0, room)).map((img) => ({ key: newKey('b'), owner, localUri: img.uri, width: img.width, height: img.height }));
        return { photos: [...d.photos, ...added] };
      }),
    [update, t],
  );
  const camera = async (owner: string) => {
    try {
      const res = await takePhoto();
      if (res.status === 'denied') explainDenied('camera');
      else if (res.status === 'picked') addPhotos(owner, res.images);
    } catch {
      toast.error(t('common.errors.generic'));
    }
  };
  const gallery = async (owner: string) => {
    try {
      const res = await pickImages(Math.max(1, MAX_PHOTOS_PER_ITEM - photosOf(draft, owner).length));
      if (res.status === 'denied') explainDenied('gallery');
      else if (res.status === 'picked') addPhotos(owner, res.images);
    } catch {
      toast.error(t('common.errors.generic'));
    }
  };
  const removePhoto = (key: string) => update((d) => ({ photos: d.photos.filter((p) => p.key !== key) }));
  const setExtras = (itemId: string, patch: Partial<{ condition: Condition; note: string }>) =>
    update((d) => ({ extras: { ...d.extras, [itemId]: { ...extrasOf(d, itemId), ...patch } } }));
  const setFree = (key: string, patch: Partial<FreeItem>) => update((d) => ({ free: d.free.map((f) => (f.key === key ? { ...f, ...patch } : f)) }));
  const removeFree = (key: string) => update((d) => ({ free: d.free.filter((f) => f.key !== key), photos: d.photos.filter((p) => p.owner !== key) }));
  const addFree = () => update((d) => ({ free: [...d.free, { key: newKey('f'), title: '', note: '', quantity: 1, condition: 'NEW' }] }));
  const removeLine = (itemId: string) => {
    useCart.getState().remove(itemId);
    update((d) => {
      const extras = { ...d.extras };
      delete extras[itemId];
      return { extras, photos: d.photos.filter((p) => p.owner !== itemId) };
    });
  };

  const doSubmit = useCallback(async () => {
    setSendWhenReady(false);
    setSubmitting(true);
    try {
      let voiceNoteUrl: string | undefined;
      if (draft.voiceUri) {
        try {
          voiceNoteUrl = await uploadRequestVoice(draft.voiceUri);
        } catch {
          throw new Error(t('market.new.voiceUploadFailed'));
        }
      }
      const sentLines = lines.map((l) => ({ itemId: l.itemId, name: productName(l, locale), quantity: l.quantity }));
      const created = await marketApi.createBatch({
        countryCode: draft.countryCode,
        regionId: draft.regionId || undefined,
        city: draft.city.trim() || undefined,
        voiceNoteUrl,
        items: buildBatchItems(sentLines, draft),
      });
      void setLastCountry(draft.countryCode);
      // Only the lines that went out leave the cart; BUY lines stay for checkout.
      useCart.getState().removeMany(sentLines.map((l) => l.itemId));
      clear();
      toast.success(t('store.batch.sent'));
      router.replace({ pathname: '/request/batch/[batchId]', params: { batchId: created.batchId } });
    } catch (err) {
      const reason = `${t('store.batch.failed')} ${errorMessage(err, t)}`;
      setSendError(reason);
      toast.error(reason);
    } finally {
      setSubmitting(false);
    }
  }, [draft, lines, locale, clear, t]);

  // Back from the sign-in without an account: the pending "send" is dropped, so signing in later
  // (to attach a file, say) does not send the request on its own.
  useFocusEffect(
    useCallback(() => {
      if (!isSignedIn()) setSendWhenReady(false);
    }, []),
  );

  // Continue a pending "send" once signed in, back on this screen, and every photo is up.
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
    setSendError(null);
    if (itemCount === 0 || tooMany) return;
    if (invalidFree.length) {
      setShowInvalid(true);
      toast.error(t('store.batch.freeTitleRequired'));
      return;
    }
    if (!draft.countryCode) {
      setCountryError(t('market.new.countryRequired'));
      return;
    }
    if (uploads.failed > 0) {
      toast.error(t('market.new.uploadsFailed'));
      return;
    }
    setSendWhenReady(true);
    if (!requireAuth('/shop/quote')) return; // the effect sends after sign-in
    if (uploads.pending > 0) toast.info(t('market.new.waitUploads'));
  };

  const title = <Stack.Screen options={{ title: t('store.batch.title') }} />;

  if (!hydrated || !ready) {
    return (
      <Screen padded={false}>
        {title}
        <DetailSkeleton />
      </Screen>
    );
  }

  if (itemCount === 0) {
    return (
      <Screen padded={false}>
        {title}
        <EmptyState
          icon="pricetags-outline"
          title={t('store.batch.empty')}
          message={t('store.batch.emptyHint')}
          action={{ label: t('store.batch.addFirst'), onPress: addFree, icon: 'add' }}
        />
      </Screen>
    );
  }

  const busy = submitting || (sendWhenReady && signedIn);
  const country = countries.data?.find((x) => x.code === draft.countryCode) ?? null;
  const region = regions.data?.find((r) => r.id === draft.regionId) ?? null;
  const placeName = region ? localizedName(region, locale) : draft.city.trim() || (country ? localizedName(country, locale) : '');
  const sendLabel = placeName ? mt('journey.request.sendTo', { place: placeName }) : t('store.batch.send');

  const conditionChips = (value: Condition, onChange: (c: Condition) => void) => (
    <View style={styles.chips} accessibilityRole="radiogroup">
      <Chip label={t('journey.request.conditionNew')} selected={value === 'NEW'} onPress={() => onChange('NEW')} />
      <Chip label={t('journey.request.conditionUsed')} selected={value === 'ANY'} onPress={() => onChange('ANY')} />
    </View>
  );

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          <Button label={sendLabel} variant="electric" size="lg" icon="send" loading={busy} disabled={tooMany} onPress={onSend} fullWidth />
          <Text variant="small" tone="muted" center>
            {tooMany ? t('store.batch.tooMany', { max: MAX_BATCH_ITEMS }) : t('store.batch.footerHint', { count: itemCount })}
          </Text>
          {signedIn ? null : (
            <WhatsAppAsk
              parts={[
                ...lines.map((l) => ({ name: productName(l, locale), quantity: l.quantity, itemId: l.itemId })),
                ...draft.free.map((f) => ({ name: f.title, quantity: f.quantity })),
              ]}
            />
          )}
        </View>
      }
    >
      {title}
      <Text variant="body">{t('store.batch.intro')}</Text>

      {lines.map((l, i) => {
        const x = extrasOf(draft, l.itemId);
        const name = productName(l, locale);
        return (
          <Rise key={l.itemId} index={Math.min(i, 4)}>
            <Card style={styles.item}>
              <CatalogCard name={name} image={l.image} itemKey={l.slug || l.itemId} onRemove={() => removeLine(l.itemId)} />
              <View style={styles.qtyRow}>
                <Text variant="label" style={styles.flex}>
                  {t('store.batch.quantity')}
                </Text>
                <QuantityStepper
                  value={Math.min(l.quantity, MAX_BATCH_QUANTITY)}
                  onChange={(q) => useCart.getState().setQuantity(l.itemId, q)}
                  max={MAX_BATCH_QUANTITY}
                  compact
                />
              </View>
              {conditionChips(x.condition, (condition) => setExtras(l.itemId, { condition }))}
              <Input
                label={t('market.catalog.noteLabel')}
                placeholder={t('market.catalog.notePlaceholder')}
                hint={looksLikeContact(x.note) ? mt('market.new.contactHint') : undefined}
                value={x.note}
                onChangeText={(note) => setExtras(l.itemId, { note })}
                multiline
                maxLength={1000}
              />
              <PhotoStrip
                photos={photosOf(draft, l.itemId)}
                max={MAX_PHOTOS_PER_ITEM}
                label={t('market.catalog.extraPhotos')}
                statusOf={uploads.statusOf}
                onRetry={uploads.retry}
                onRemove={removePhoto}
                onCamera={() => void camera(l.itemId)}
                onGallery={() => void gallery(l.itemId)}
              />
            </Card>
          </Rise>
        );
      })}

      {draft.free.map((f) => {
        const invalid = showInvalid && invalidFree.includes(f.key);
        return (
          <Card key={f.key} style={styles.item}>
            <View style={styles.qtyRow}>
              <Text variant="label" tone="muted" style={styles.flex}>
                {t('store.batch.freeBadge')}
              </Text>
              <Button label={t('store.batch.removeFree')} variant="ghost" size="sm" icon="trash-outline" onPress={() => removeFree(f.key)} />
            </View>
            <Input
              label={t('store.batch.freeTitle')}
              placeholder={t('store.batch.freeTitlePlaceholder')}
              value={f.title}
              maxLength={200}
              error={invalid ? t('store.batch.freeTitleRequired') : null}
              onChangeText={(v) => setFree(f.key, { title: v })}
            />
            <View style={styles.qtyRow}>
              <Text variant="label" style={styles.flex}>
                {t('store.batch.quantity')}
              </Text>
              <QuantityStepper value={f.quantity} onChange={(q) => setFree(f.key, { quantity: q })} max={MAX_BATCH_QUANTITY} compact />
            </View>
            {conditionChips(f.condition, (condition) => setFree(f.key, { condition }))}
            <Input
              label={t('market.catalog.noteLabel')}
              placeholder={t('market.catalog.notePlaceholder')}
              hint={looksLikeContact(f.note) ? mt('market.new.contactHint') : undefined}
              value={f.note}
              onChangeText={(v) => setFree(f.key, { note: v })}
              multiline
              maxLength={1000}
            />
            <PhotoStrip
              photos={photosOf(draft, f.key)}
              max={MAX_PHOTOS_PER_ITEM}
              label={t('store.batch.photos')}
              statusOf={uploads.statusOf}
              onRetry={uploads.retry}
              onRemove={removePhoto}
              onCamera={() => void camera(f.key)}
              onGallery={() => void gallery(f.key)}
            />
          </Card>
        );
      })}

      {itemCount < MAX_BATCH_ITEMS ? <Button label={t('store.batch.addFree')} variant="outline" icon="add" onPress={addFree} fullWidth /> : null}

      {draft.photos.length > 0 && !signedIn ? <Text variant="small" tone="muted">{t('market.new.photosAfterSignIn')}</Text> : null}
      {signedIn && uploads.pending > 0 ? <Text variant="small" tone="link">{t('market.new.photosUploading')}</Text> : null}
      {uploads.failed > 0 ? (
        <Text variant="small" tone="danger" accessibilityRole="alert">
          {t('market.new.uploadsFailed')}
        </Text>
      ) : null}

      <View style={styles.section}>
        <Text variant="label">{t('store.batch.voiceLabel')}</Text>
        <VoiceNoteField uri={draft.voiceUri} onChange={(voiceUri) => update({ voiceUri })} />
      </View>

      <View style={styles.section}>
        <Text variant="label">{t('market.new.placeLabel')}</Text>
        <PlacePicker
          value={{ countryCode: draft.countryCode, regionId: draft.regionId, city: draft.city }}
          onChange={(p) => {
            update(p);
            setCountryError(null);
          }}
          canPreselect={ready}
        />
        {countryError ? (
          <Text variant="caption" tone="danger" accessibilityRole="alert">
            {countryError}
          </Text>
        ) : null}
      </View>

      {!signedIn ? <Text variant="small" tone="muted">{t('market.new.guestHint')}</Text> : null}
      {sendError ? (
        <Text variant="caption" tone="danger" accessibilityRole="alert">
          {sendError}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { gap: 12 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  section: { gap: 8 },
  footer: { gap: 8 },
  flex: { flex: 1 },
});
