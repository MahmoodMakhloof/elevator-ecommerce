/**
 * OWNER: agent "USED-MARKET". Sell something (OLX-style, one screen) or edit
 * it (?id=). Anyone signed in can sell. Required: photos (1–10), category,
 * title, description, price (+ «قابل للتفاوض»), place (pre-filled from the
 * account's country). Optional, under «تفاصيل إضافية»: condition, brand,
 * model, year, quantity, private documents (inspection certificate…).
 * A listing in a safety category waits for admin review before it goes live.
 */
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import {
  Button,
  Chip,
  CountryPicker,
  ErrorState,
  ImageGrid,
  Input,
  Loading,
  Screen,
  Text,
  apiErrorMessage,
  localizedName,
  normalizeDigits,
  pickDocuments,
  pickImages,
  takePhoto,
  toast,
  uploadCompressedImage,
  useApi,
  useCountries,
  useI18n,
  useRegions,
  useSession,
  usedApi,
  type PickedImage,
} from '@montra/core';
import { UsedFiles, useCategoryName, useUsedCategories } from '../../src/features/used/kit';
import { useUsedGate } from '../../src/features/used/gate';

export default function UsedListingFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;
  const { t, locale } = useI18n();
  const gate = useUsedGate();
  const user = useSession((s) => s.user);
  const elig = useApi((signal) => usedApi.eligibility(signal), [user?.id], { enabled: !!user });
  const existing = useApi((signal) => usedApi.listing(String(id), signal), [id, user?.id], { enabled: editing && !!user });
  const { data: countries } = useCountries();
  const cats = useUsedCategories();
  const catName = useCategoryName();

  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [negotiable, setNegotiable] = useState(false);
  const [countryCode, setCountryCode] = useState<string | null>(user?.countryCode ?? 'EG');
  const [regionId, setRegionId] = useState<string | null>(null);
  const [city, setCity] = useState('');
  const [more, setMore] = useState(false);
  const [condition, setCondition] = useState<usedApi.UsedCondition | null>(null);
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [documents, setDocuments] = useState<usedApi.UsedFile[]>([]);
  const [saving, setSaving] = useState(false);
  const regions = useRegions(countryCode);

  // Guests are sent to sign-in once (customer app); the business app is always signed in.
  useEffect(() => {
    if (!user) gate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    const l = existing.data;
    if (!l) return;
    setImages(l.images);
    setCategoryId(l.categoryId);
    setTitle(l.title);
    setDescription(l.description ?? '');
    setPrice(l.price != null ? String(l.price) : '');
    setNegotiable(l.priceMode === 'NEGOTIABLE');
    setCountryCode(l.countryCode);
    setRegionId(l.regionId);
    setCity(l.city ?? '');
    setCondition(l.condition);
    setBrand(l.brand ?? '');
    setModel(l.model ?? '');
    setYear(l.year ? String(l.year) : '');
    setQuantity(String(l.quantity));
    setDocuments(l.documents);
  }, [existing.data]);

  if (!user) return <Loading />;
  if (elig.loading || (editing && existing.loading)) return <Loading />;
  if (elig.error) return <ErrorState error={elig.error} onRetry={elig.reload} />;
  if (editing && existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;

  const e = elig.data;
  const category = cats.data?.find((c) => c.id === categoryId) ?? null;
  const currency = countries?.find((c) => c.code === countryCode)?.currency ?? '';

  const addImages = async (source: 'camera' | 'gallery') => {
    const res = source === 'camera' ? await takePhoto() : await pickImages(usedApi.MAX_IMAGES - images.length);
    if (res.status === 'denied') return toast.error(t('used.form.permissionDenied'));
    if (res.status !== 'picked') return;
    for (const img of res.images as PickedImage[]) {
      setUploading((n) => n + 1);
      try {
        const url = await uploadCompressedImage(img);
        setImages((prev) => (prev.length < usedApi.MAX_IMAGES ? [...prev, url] : prev));
      } catch {
        toast.error(t('used.form.uploadFailed'));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const addDocument = async () => {
    const picked = await pickDocuments({ maxSizeMb: 10, types: ['application/pdf', 'image/*'] });
    for (const name of picked.tooLarge) toast.error(t('used.form.tooLarge', { name }));
    for (const doc of picked.files.slice(0, usedApi.MAX_DOCUMENTS - documents.length)) {
      try {
        const f = await usedApi.uploadFile(doc);
        setDocuments((prev) => [...prev, f]);
      } catch (err) {
        toast.error(apiErrorMessage(err, t('used.form.uploadFailed')));
      }
    }
  };

  const clearError = (k: string) => setFieldErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));

  const submit = async () => {
    const priceNum = Number(normalizeDigits(price));
    const found: Record<string, string | undefined> = {
      photos: images.length ? undefined : t('used.form.needPhoto'),
      category: categoryId ? undefined : t('used.form.needCategory'),
      title: title.trim().length < 3 ? t('used.form.needTitle') : undefined,
      description: description.trim().length < 3 ? t('used.form.needDescription') : undefined,
      price: priceNum > 0 ? undefined : t('used.form.needPrice'),
    };
    setFieldErrors(found);
    setSubmitError(null);
    if (Object.values(found).some(Boolean) || !categoryId) {
      toast.error(t('common.states.fixFields'));
      return;
    }
    const input: usedApi.ListingInput = {
      title: title.trim(),
      categoryId,
      description: description.trim(),
      price: priceNum,
      priceMode: negotiable ? 'NEGOTIABLE' : 'FIXED',
      countryCode: countryCode ?? 'EG',
      regionId,
      city: city.trim() || null,
      condition,
      brand: brand.trim() || null,
      model: model.trim() || null,
      year: year.trim() ? Number(normalizeDigits(year)) : null,
      quantity: Math.max(1, Number(normalizeDigits(quantity)) || 1),
      images,
      documents: documents.map((d) => d.url),
    };
    setSaving(true);
    try {
      const { countryCode: _c, ...patch } = input;
      const saved = editing ? await usedApi.update(String(id), patch) : await usedApi.create(input);
      toast.success(saved.status === 'PENDING_REVIEW' ? t('used.form.sentForReview') : editing ? t('used.form.savedChanges') : t('used.form.published'));
      router.replace({ pathname: '/used/[id]', params: { id: saved.id } } as Href);
    } catch (err) {
      const reason = apiErrorMessage(err, t('used.listing.failed'));
      setSubmitError(reason);
      toast.error(reason);
    } finally {
      setSaving(false);
    }
  };

  const blocked = !editing && e && !e.canList;
  const blockText = e?.blockedBy === 'SELLER_MUTED' ? t('used.form.muted') : e?.blockedBy === 'USED_DAILY_CAP' ? t('used.form.dailyReached') : t('used.form.capReached');

  return (
    <Screen
      scroll
      footer={<Button label={editing ? t('used.form.saveChanges') : t('used.form.publish')} fullWidth loading={saving} disabled={!!blocked || uploading > 0} onPress={() => void submit()} />}
    >
      <Stack.Screen options={{ title: editing ? t('used.form.titleEdit') : t('used.form.titleNew') }} />
      <View style={styles.gap}>
        {blocked ? <Text variant="caption" tone="danger">{blockText}</Text> : null}
        {submitError ? <Text variant="caption" tone="danger" accessibilityRole="alert">{submitError}</Text> : null}

        <Text variant="label">{t('used.form.photos')}</Text>
        <ImageGrid images={images} onRemove={(i) => setImages((p) => p.filter((_, j) => j !== i))} />
        {fieldErrors.photos ? <Text variant="caption" tone="danger" accessibilityRole="alert">{fieldErrors.photos}</Text> : null}
        <View style={styles.row}>
          <Button label={t('used.form.camera')} size="sm" variant="outline" icon="camera-outline" disabled={images.length >= usedApi.MAX_IMAGES} loading={uploading > 0} onPress={() => void addImages('camera')} />
          <Button label={t('used.form.gallery')} size="sm" variant="outline" icon="images-outline" disabled={images.length >= usedApi.MAX_IMAGES} onPress={() => void addImages('gallery')} />
        </View>

        <Text variant="label">{t('used.form.category')}</Text>
        <View style={styles.wrap}>
          {(cats.data ?? []).map((c) => (
            <Chip key={c.id} label={catName(c)} selected={categoryId === c.id} onPress={() => { setCategoryId(c.id); clearError('category'); }} />
          ))}
        </View>
        {fieldErrors.category ? <Text variant="caption" tone="danger" accessibilityRole="alert">{fieldErrors.category}</Text> : null}
        {category?.safetyCritical ? (
          <Text variant="caption" tone="warning">{e?.safetyPolicy === 'BLOCK' ? t('used.form.safetyBlocked') : t('used.form.safetyReview')}</Text>
        ) : null}

        <Input label={t('used.form.title')} placeholder={t('used.form.titlePlaceholder')} value={title} onChangeText={(v) => { setTitle(v); clearError('title'); }} error={fieldErrors.title} maxLength={150} />
        <Input label={t('used.form.description')} hint={t('used.form.descriptionHint')} value={description} onChangeText={(v) => { setDescription(v); clearError('description'); }} error={fieldErrors.description} multiline maxLength={4000} />

        <Input label={t('used.form.price', { currency })} value={price} onChangeText={(v) => { setPrice(v); clearError('price'); }} error={fieldErrors.price} keyboardType="decimal-pad" ltr />
        <View style={styles.row}>
          <Chip label={t('used.priceMode.NEGOTIABLE')} icon={negotiable ? 'checkmark' : undefined} selected={negotiable} onPress={() => setNegotiable((v) => !v)} />
        </View>

        {countries && !editing ? (
          <CountryPicker countries={countries} value={countryCode} onChange={(c) => { setCountryCode(c); setRegionId(null); }} label={t('used.form.country')} />
        ) : null}
        {regions.data?.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {regions.data.map((r) => (
              <Chip key={r.id} label={localizedName(r, locale)} selected={regionId === r.id} onPress={() => setRegionId(regionId === r.id ? null : r.id)} />
            ))}
          </ScrollView>
        ) : null}

        <Button
          label={t('used.form.more')}
          variant="ghost"
          icon={more ? 'chevron-up' : 'chevron-down'}
          onPress={() => setMore((v) => !v)}
          accessibilityLabel={t('used.form.more')}
        />
        {more ? (
          <View style={styles.gap}>
            <Text variant="label">{t('used.form.condition')}</Text>
            <View style={styles.wrap}>
              {usedApi.USED_CONDITIONS.map((c) => (
                <Chip key={c} label={t(`used.condition.${c}`)} selected={condition === c} onPress={() => setCondition(condition === c ? null : c)} />
              ))}
            </View>
            <View style={styles.row}>
              <Input containerStyle={styles.flex} label={t('used.form.brand')} value={brand} onChangeText={setBrand} maxLength={80} />
              <Input containerStyle={styles.flex} label={t('used.form.model')} value={model} onChangeText={setModel} maxLength={80} />
            </View>
            <View style={styles.row}>
              <Input containerStyle={styles.flex} label={t('used.form.year')} value={year} onChangeText={setYear} keyboardType="numeric" ltr maxLength={4} />
              <Input containerStyle={styles.flex} label={t('used.form.quantity')} value={quantity} onChangeText={setQuantity} keyboardType="numeric" ltr maxLength={6} />
            </View>
            <Input label={t('used.form.city')} value={city} onChangeText={setCity} maxLength={100} />
            <Text variant="label">{t('used.form.documents')}</Text>
            <Text variant="caption" tone="muted">{t('used.form.documentsHint')}</Text>
            <UsedFiles files={documents} />
            <View style={styles.row}>
              <Button label={t('used.form.addDocument')} size="sm" variant="outline" icon="attach-outline" disabled={documents.length >= usedApi.MAX_DOCUMENTS} onPress={() => void addDocument()} />
              {documents.length ? <Button label={t('used.listing.remove')} size="sm" variant="ghost" onPress={() => setDocuments((d) => d.slice(0, -1))} /> : null}
            </View>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex: { flex: 1 },
});
