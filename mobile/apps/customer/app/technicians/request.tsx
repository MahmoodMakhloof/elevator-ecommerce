/**
 * OWNER: agent "PROVIDERS". «اطلب فني»: service, one-line problem, optional
 * photos / voice note / elevator facts, where (country + region) and when.
 * POST /service-jobs notifies matching providers (service + coverage).
 * Sign-in is asked for only at submit; the form state survives the modal.
 * Params (optional): `service` = a category slug to pre-select (installation,
 * maintenance…: see src/features/services/technicianRequest.ts), `title` = a
 * one-line prefill. When the country does not offer that category, the title
 * is prefilled with the service name instead so the request keeps its intent.
 * Also `urgent`, `floors`, `kind`, `buildingType`, `capacityKg`, `doorType` (same keys as the
 * web parseOfferPrefill): urgent/floors/kind fill their fields; building, capacity and door
 * become the first line of the details.
 */

import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Chip,
  CountryPicker,
  ImageGrid,
  Input,
  Screen,
  SectionHeader,
  Text,
  VoiceNotePlayer,
  apiErrorMessage,
  normalizeDigits,
  pickImages,
  servicesApi,
  toast,
  uploadCompressedImage,
  uploadVoice,
  useCountries,
  useI18n,
  useSession,
  useVoiceRecorder,
  explainPermissionDenied,
  pilotApi,
} from '@montra/core';
import { CategoryPicker } from '../../src/features/services/CategoryPicker';
import { RegionChips } from '../../src/features/services/RegionChips';
import { PRESET_TITLES, findCategoryBySlug, parseTechnicianPrefill, prefillDetailParts } from '../../src/features/services/technicianRequest';
import { WaitlistCard } from '../../src/features/pilot/WaitlistCard';
import { useRequireAuth, useSignedInAction } from '../../src/lib/auth';

const KINDS: servicesApi.ElevatorKind[] = ['PASSENGER', 'FREIGHT', 'HOME', 'HOSPITAL', 'ESCALATOR', 'OTHER'];

export default function RequestTechnicianScreen() {
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  // Read once: the same keys as the web parseOfferPrefill (calculator, cabin order, home…).
  const [prefill] = useState(() => parseTechnicianPrefill(params));
  const presetSlug = prefill.service;
  const presetTitle = prefill.title ?? '';
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const requireAuth = useRequireAuth();
  const countries = useCountries();
  const rec = useVoiceRecorder();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [title, setTitle] = useState(presetTitle);
  const [description, setDescription] = useState(() =>
    prefillDetailParts(prefill)
      .map((part) => t(part.key, part.params))
      .join(' · '),
  );
  const [images, setImages] = useState<string[]>([]);
  // «فني فوري»: the address line, so the nearest technician can find the place.
  const [addressLine, setAddressLine] = useState('');
  const [uploading, setUploading] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [kind, setKind] = useState<servicesApi.ElevatorKind | null>(prefill.kind ?? null);
  const [floors, setFloors] = useState(prefill.floors ? String(prefill.floors) : '');
  const [brand, setBrand] = useState('');
  const [countryCode, setCountryCode] = useState(user?.countryCode ?? 'EG');
  const [regionId, setRegionId] = useState<string | null>(null);
  const [city, setCity] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [urgent, setUrgent] = useState(!!prefill.urgent);
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ service?: string; title?: string; region?: string; other?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** The pilot refused the area (PILOT_OUT_OF_AREA): the waitlist card replaces the error. */
  const [outOfArea, setOutOfArea] = useState<string | null>(null);
  // «خدمات أخرى» (v11): the customer says which service; dispatch goes to providers offering «other».
  const [otherService, setOtherService] = useState('');
  const [otherSlugId, setOtherSlugId] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    servicesApi
      .categories(countryCode)
      .then((list) => alive && setOtherSlugId(list.find((c) => c.slug === servicesApi.OTHER_CATEGORY_SLUG)?.id ?? null))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [countryCode]);
  const isOther = !!categoryId && categoryId === otherSlugId;
  // Pre-select the service asked for by the entry point (once, for the first country).
  const preset = useRef(false);
  useEffect(() => {
    if (!presetSlug || preset.current) return;
    let alive = true;
    servicesApi
      .categories(countryCode)
      .then((list) => {
        if (!alive || preset.current) return;
        preset.current = true;
        const found = findCategoryBySlug(list, presetSlug);
        if (found) setCategoryId((cur) => cur ?? found.id);
        else if (PRESET_TITLES.has(presetSlug)) setTitle((cur) => cur || t(`services.request.preset.${presetSlug}`));
      })
      .catch(() => {
        // The picker shows its own error; the customer can still choose by hand.
      });
    return () => {
      alive = false;
    };
  }, [presetSlug, countryCode, t]);
  const clearError = (k: 'service' | 'title' | 'region' | 'other') => setFieldErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));

  const addPhotos = async () => {
    // Photos and the voice note go up as they are added, so they need the account first.
    if (!requireAuth()) return;
    const res = await pickImages(servicesApi.MAX_JOB_IMAGES - images.length);
    if (res.status !== 'picked') return;
    setUploading(true);
    try {
      for (const img of res.images) {
        const url = await uploadCompressedImage(img);
        setImages((prev) => [...prev, url].slice(0, servicesApi.MAX_JOB_IMAGES));
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.request.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  const toggleRecord = async () => {
    if (rec.recording) {
      const uri = await rec.stop().catch(() => null);
      if (!uri) return;
      try {
        setVoiceUrl(await uploadVoice(uri));
      } catch (err) {
        toast.error(apiErrorMessage(err, t('services.request.uploadFailed')));
      }
    } else {
      if (!requireAuth()) return;
      const result = await rec.start();
      if (result === 'denied') explainPermissionDenied('mic');
      else if (result === 'failed') toast.error(t('common.media.recordFailed'));
    }
  };

  /** Sends now, or by itself once a guest is back from the sign-in. */
  const post = useSignedInAction(() => void send());
  const submit = () => {
    const found = {
      service: categoryId ? undefined : t('services.request.serviceRequired'),
      title: title.trim().length < 2 ? t('services.request.titleRequired') : undefined,
      region: regionId ? undefined : t('services.request.regionRequired'),
      other: isOther && otherService.trim().length < 2 ? t('services.request.otherServiceRequired') : undefined,
    };
    setFieldErrors(found);
    setSubmitError(null);
    setOutOfArea(null);
    if (!categoryId || !regionId || found.title || found.other) {
      toast.error(t('common.states.fixFields'));
      return;
    }
    post();
  };

  const send = async () => {
    if (!categoryId || !regionId) return;
    setBusy(true);
    try {
      const n = parseInt(normalizeDigits(floors), 10);
      const elevator: servicesApi.ElevatorDetails = { ...(kind ? { type: kind } : {}), ...(n > 0 ? { floors: n } : {}) };
      const job = await servicesApi.createJob({
        categoryId,
        title: title.trim(),
        otherService: isOther ? otherService.trim() : undefined,
        description: description.trim() || undefined,
        elevator: Object.keys(elevator).length ? elevator : undefined,
        brand: brand.trim() || undefined,
        images: images.length ? images : undefined,
        voiceNoteUrl: voiceUrl ?? undefined,
        countryCode,
        regionId,
        city: city.trim() || undefined,
        preferredTime: preferredTime.trim() || undefined,
        urgent,
        addressLine: addressLine.trim() || undefined,
        source: 'APP',
      });
      if (job.instant) {
        toast.success(t('services.instant.request.started'));
        router.replace({ pathname: '/technicians/jobs/[id]', params: { id: job.id } });
        return;
      }
      toast.success(t('services.request.sent', { count: job.providersNotified }));
      // `sent`: the real reach (providersNotified) for the waiting state.
      router.replace({ pathname: '/technicians/jobs/[id]', params: { id: job.id, sent: String(Math.max(0, job.providersNotified || 0)) } });
    } catch (err) {
      if (pilotApi.pilotRefusalCode(err) === 'PILOT_OUT_OF_AREA') {
        setOutOfArea(pilotApi.pilotRefusalMessage(err));
      } else {
        const reason = apiErrorMessage(err, t('services.request.failed'));
        setSubmitError(reason);
        toast.error(reason);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('services.screens.request') }} />
      <View style={styles.gap}>
        <Text variant="small" tone="muted">{t('services.request.intro')}</Text>
        {outOfArea !== null ? (
          <WaitlistCard countryCode={countryCode} regionId={regionId} city={city.trim() || null} section="technicians" message={outOfArea || undefined} />
        ) : null}
        <SectionHeader title={t('services.request.service')} />
        {submitError ? <Text variant="caption" tone="danger" accessibilityRole="alert">{submitError}</Text> : null}
        <CategoryPicker countryCode={countryCode} selected={categoryId ? [categoryId] : []} onToggle={(id) => { setCategoryId(id); clearError('service'); }} />
        {fieldErrors.service ? <Text variant="caption" tone="danger" accessibilityRole="alert">{fieldErrors.service}</Text> : null}
        {isOther ? (
          <Input
            label={t('services.request.otherService')}
            placeholder={t('services.request.otherServicePlaceholder')}
            value={otherService}
            onChangeText={(v) => { setOtherService(v); clearError('other'); }}
            error={fieldErrors.other}
            maxLength={120}
          />
        ) : null}
        <Input
          label={t('services.request.title')}
          placeholder={t('services.request.titlePlaceholder')}
          value={title}
          onChangeText={(v) => { setTitle(v); clearError('title'); }}
          error={fieldErrors.title}
          maxLength={200}
          hint={t('services.request.contactHint')}
        />
        <Input label={t('services.request.description')} value={description} onChangeText={setDescription} multiline maxLength={4000} />

        <Text variant="label">{t('services.request.photos')}</Text>
        <ImageGrid
          images={images}
          onRemove={(i) => setImages((prev) => prev.filter((_, j) => j !== i))}
          onAdd={images.length < servicesApi.MAX_JOB_IMAGES ? () => void addPhotos() : undefined}
          addLabel={t('services.request.addPhoto')}
          busyIndexes={uploading ? [images.length] : undefined}
        />

        <Text variant="label">{t('services.request.voice')}</Text>
        {voiceUrl ? (
          <View style={styles.gapSm}>
            <VoiceNotePlayer uri={voiceUrl} />
            <Button label={t('services.request.removeVoice')} variant="ghost" size="sm" icon="trash-outline" onPress={() => setVoiceUrl(null)} />
          </View>
        ) : (
          <Button
            label={rec.recording ? `${t('services.request.stop')} ${rec.durationSec}s` : t('services.request.record')}
            variant="outline"
            icon={rec.recording ? 'stop-circle-outline' : 'mic-outline'}
            onPress={() => void toggleRecord()}
          />
        )}

        <Text variant="label">{t('services.request.elevatorType')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {KINDS.map((k) => (
            <Chip key={k} label={t(`services.elevator.${k}`)} selected={kind === k} onPress={() => setKind(kind === k ? null : k)} />
          ))}
        </ScrollView>
        <View style={styles.row}>
          <Input label={t('services.request.floors')} value={floors} onChangeText={setFloors} keyboardType="number-pad" ltr containerStyle={styles.flex} />
          <Input label={t('services.request.brand')} value={brand} onChangeText={setBrand} maxLength={100} containerStyle={styles.flex} />
        </View>

        <SectionHeader title={t('services.request.place')} />
        <CountryPicker
          countries={countries.data ?? []}
          value={countryCode}
          label={t('services.request.country')}
          onChange={(c) => {
            setCountryCode(c);
            setRegionId(null);
            setCategoryId(null);
          }}
        />
        <Text variant="label">{t('services.request.region')}</Text>
        <RegionChips countryCode={countryCode} value={regionId} onChange={(id) => { setRegionId(id); clearError('region'); }} />
        {fieldErrors.region ? <Text variant="caption" tone="danger" accessibilityRole="alert">{fieldErrors.region}</Text> : null}
        <Input label={t('services.request.city')} value={city} onChangeText={setCity} maxLength={100} />
        <Input label={t('services.instant.request.address')} value={addressLine} onChangeText={setAddressLine} maxLength={300} />
        <Input
          label={t('services.request.preferredTime')}
          placeholder={t('services.request.preferredTimePlaceholder')}
          value={preferredTime}
          onChangeText={setPreferredTime}
          maxLength={200}
        />
        <Chip label={t('services.request.urgent')} icon="alert-circle-outline" selected={urgent} onPress={() => setUrgent((v) => !v)} />
        <Button label={t('services.request.submit')} size="lg" variant="electric" fullWidth loading={busy} disabled={uploading || rec.recording} onPress={submit} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  gapSm: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
