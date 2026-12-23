/**
 * OWNER: agent "business-trader" — Request a new catalog item.
 *
 * Camera-first: photos are compressed and uploaded as soon as they are picked
 * (uploadCompressedImage → POST /upload/image) so submitting is instant.
 * While the trader types a name we look for similar catalog items
 * (GET /item-requests/similar) and offer to price one of those instead —
 * duplicates are the main reason requests get rejected.
 * Submit: POST /item-requests (name or nameAr required, categoryId required).
 */

import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  Button,
  ErrorState,
  ImageGrid,
  Input,
  normalizeDigits,
  Loading,
  Screen,
  Text,
  pickImages,
  takePhoto,
  toast,
  traderApi,
  uploadCompressedImage,
  useApi,
  useI18n,
  useTheme,
  type PickedImage,
  listSeparator,
  currencyLabel,
} from '@montra/core';
import { CategoryPicker } from '../../../src/features/trader/itemRequests/CategoryPicker';
import { Section } from '../../../src/features/trader/shared/Section';
import { actionErrorMessage } from '../../../src/features/trader/shared/errors';
import { itemName } from '../../../src/features/trader/shared/format';

interface Photo {
  key: string;
  uri: string;
  url: string | null;
  failed?: boolean;
}

const MAX = traderApi.MAX_ITEM_REQUEST_IMAGES;

export default function NewItemRequestScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const tree = useApi(() => traderApi.categoryTree(), []);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [nameAr, setNameAr] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [categoryNote, setCategoryNote] = useState('');
  const [brand, setBrand] = useState('');
  const [description, setDescription] = useState('');
  // v10: optional price + stock → the listing is created for me when the item is approved.
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [errors, setErrors] = useState<{ name?: string; category?: string; price?: string; stock?: string }>({});
  const [similar, setSimilar] = useState<traderApi.CatalogItem[]>([]);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);

  // Debounced duplicate check on the name the trader is typing.
  useEffect(() => {
    const q = (nameAr.trim() || name.trim());
    if (q.length < 3) {
      setSimilar([]);
      return;
    }
    let alive = true;
    const timer = setTimeout(() => {
      traderApi
        .similarItems(q)
        .then((items) => alive && setSimilar(items.slice(0, 5)))
        .catch(() => undefined);
    }, 600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [nameAr, name]);

  const upload = (picked: PickedImage[]) => {
    const added: Photo[] = picked.map((p) => ({ key: `p${(seq.current += 1)}`, uri: p.uri, url: null }));
    setPhotos((prev) => [...prev, ...added].slice(0, MAX));
    added.forEach((photo, i) => {
      uploadCompressedImage(picked[i])
        .then((url) => setPhotos((prev) => prev.map((p) => (p.key === photo.key ? { ...p, url } : p))))
        .catch(() => {
          toast.error(t('common.media.uploadFailed'));
          setPhotos((prev) => prev.filter((p) => p.key !== photo.key));
        });
    });
  };

  const addPhoto = () => {
    if (photos.length >= MAX) {
      toast.info(t('common.media.maxImages', { max: MAX }));
      return;
    }
    const handle = async (fn: () => ReturnType<typeof takePhoto>, deniedKey: string) => {
      const res = await fn();
      if (res.status === 'picked') upload(res.images);
      else if (res.status === 'denied')
        Alert.alert(t(deniedKey), undefined, [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('common.media.openSettings'), onPress: () => void Linking.openSettings() },
        ]);
    };
    Alert.alert(t('common.media.addPhoto'), undefined, [
      { text: t('common.media.takePhoto'), onPress: () => void handle(takePhoto, 'common.media.permissionCamera') },
      { text: t('common.media.pickFromGallery'), onPress: () => void handle(() => pickImages(MAX - photos.length), 'common.media.permissionGallery') },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const uploading = photos.some((p) => !p.url);

  const submit = async () => {
    const errs: typeof errors = {};
    if (!nameAr.trim() && !name.trim()) errs.name = t('trader.itemRequests.nameRequired');
    if (!categoryId) errs.category = t('trader.itemRequests.categoryRequired');
    const priceN = price.trim() ? Number(normalizeDigits(price).replace(/[,\s]/g, '')) : null;
    const stockN = stock.trim() ? Number(normalizeDigits(stock)) : null;
    if (priceN !== null && !(Number.isFinite(priceN) && priceN > 0 && priceN <= 100_000_000)) errs.price = t('seller.itemRequest.priceInvalid');
    if (stockN !== null && !(Number.isInteger(stockN) && stockN >= 0 && stockN <= 1_000_000)) errs.stock = t('seller.itemRequest.stockInvalid');
    setErrors(errs);
    if (Object.keys(errs).length || !categoryId) return;
    setSaving(true);
    try {
      await traderApi.createItemRequest({
        nameAr: nameAr.trim() || undefined,
        name: name.trim() || undefined,
        categoryId,
        categoryNote: categoryNote.trim() || undefined,
        brand: brand.trim() || undefined,
        description: description.trim() || undefined,
        images: photos.map((p) => p.url).filter((u): u is string => !!u),
        ...(priceN !== null ? { price: Math.round(priceN * 100) / 100 } : {}),
        ...(stockN !== null ? { stock: stockN } : {}),
      });
      toast.success(t('trader.itemRequests.submitted'));
      if (router.canGoBack()) router.back();
      else router.replace('/trader/item-requests');
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const title = <Stack.Screen options={{ title: t('trader.screens.newItemRequest') }} />;
  if (tree.loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (!tree.data) return <Screen padded={false}>{title}<ErrorState error={tree.error} onRetry={tree.reload} /></Screen>;

  return (
    <Screen
      scroll
      footer={
        <Button
          label={uploading ? t('trader.itemRequests.uploadingPhotos') : t('trader.itemRequests.submit')}
          icon="send"
          variant="electric"
          size="lg"
          fullWidth
          loading={saving}
          disabled={uploading}
          onPress={() => void submit()}
        />
      }
    >
      {title}
      <Text variant="caption">{t('trader.itemRequests.formHint')}</Text>

      <Section title={t('trader.itemRequests.photos')} icon="camera-outline">
        <Text variant="caption">{t('trader.itemRequests.photosHint', { max: MAX })}</Text>
        <ImageGrid
          images={photos.map((p) => p.uri)}
          busyIndexes={photos.map((p, i) => (p.url ? -1 : i)).filter((i) => i >= 0)}
          onRemove={(i) => setPhotos((prev) => prev.filter((_, j) => j !== i))}
          onAdd={photos.length < MAX ? addPhoto : undefined}
        />
      </Section>

      <Section>
        <Input label={t('trader.itemRequests.nameAr')} value={nameAr} maxLength={191} onChangeText={setNameAr} error={errors.name} />
        <Input label={t('trader.itemRequests.name')} value={name} maxLength={191} ltr autoCapitalize="words" onChangeText={setName} hint={t('trader.itemRequests.nameHint')} />
        {similar.length ? (
          <View style={{ gap: theme.spacing.sm, padding: theme.spacing.md, borderRadius: theme.radius.md, backgroundColor: theme.colors.accent }}>
            <Text variant="caption" style={{ color: theme.colors.accentText }}>
              {t('trader.itemRequests.similarFound')}
            </Text>
            {similar.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => router.push({ pathname: '/trader/products/new', params: { itemId: item.id } })}
                accessibilityRole="link"
                accessibilityLabel={`${itemName(item, locale)}${listSeparator()}${t('trader.itemRequests.addListingInstead')}`}
                style={{ minHeight: 44, justifyContent: 'center' }}
              >
                <Text variant="label" tone="electric">{itemName(item, locale)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <CategoryPicker tree={tree.data} value={categoryId} onChange={(id) => { setCategoryId(id); setErrors((e) => ({ ...e, category: undefined })); }} error={errors.category} />
        <Input label={`${t('trader.itemRequests.categoryNote')} (${t('common.optional')})`} placeholder={t('trader.itemRequests.categoryNotePlaceholder')} value={categoryNote} maxLength={500} onChangeText={setCategoryNote} />
        <Input label={`${t('trader.itemRequests.brand')} (${t('common.optional')})`} value={brand} maxLength={191} onChangeText={setBrand} />
        <Input label={`${t('trader.itemRequests.description')} (${t('common.optional')})`} placeholder={t('trader.itemRequests.descriptionPlaceholder')} value={description} multiline onChangeText={setDescription} />
      </Section>

      <Section title={t('seller.itemRequest.offerTitle')} icon="pricetag-outline">
        <Text variant="caption">{t('seller.itemRequest.offerHint')}</Text>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Input
              label={t('seller.itemRequest.price', { currency: currencyLabel(traderApi.STORE_CURRENCY, locale) })}
              value={price}
              onChangeText={(v) => {
                setPrice(normalizeDigits(v).replace(/[^\d.,]/g, ''));
                setErrors((e) => ({ ...e, price: undefined }));
              }}
              keyboardType="decimal-pad"
              maxLength={12}
              ltr
              error={errors.price}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={t('seller.itemRequest.stock')}
              value={stock}
              onChangeText={(v) => {
                setStock(normalizeDigits(v).replace(/\D/g, ''));
                setErrors((e) => ({ ...e, stock: undefined }));
              }}
              keyboardType="number-pad"
              maxLength={7}
              ltr
              error={errors.stock}
            />
          </View>
        </View>
      </Section>
    </Screen>
  );
}
