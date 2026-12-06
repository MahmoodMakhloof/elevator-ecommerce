/**
 * PAUSED (owner decision 2026-12-06): Montra no longer takes NEW managed
 * bookings; installation / maintenance / repair / modernization are an open
 * market («اطلب فني», /technicians/request). This form is kept, unrouted, so
 * the flow can be restored; /project/services/new now redirects to the
 * technician request. Existing requests stay visible (/project/services/[id]).
 *
 * OWNER: agent "customer-projects" — New service/maintenance request.
 * Params: optional `type` (NEW_INSTALLATION | REPAIR | MAINTENANCE_CONTRACT | MODERNIZATION).
 *
 * Inspection-led booking like the web /services/book: pick the service and
 * the governorate (each served governorate has its own inspection fee from
 * GET /public/services/coverage), describe the building, add photos, say
 * where and when. POST /service-requests then opens the request, where the
 * inspection fee is paid by transfer and the receipt uploaded.
 */

import { useMemo, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import {
  Button,
  ImageGrid,
  Input,
  Loading,
  Screen,
  Text,
  apiErrorMessage,
  formatMoney,
  localizedName,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { SignInPrompt } from '../../../components/SignInPrompt';
import { ChoiceChips } from '../shared/ChoiceChips';
import { Stepper } from '../shared/Stepper';
import { usePhotoUploads } from './usePhotoUploads';
import { upcomingDays } from './dateChoices';
import { CAPACITY_PRESETS } from '../project/specOptions';

const PHONE = /^\+?[\d\s()-]{7,20}$/;
const isType = (v: unknown): v is projectsApi.ServiceType => typeof v === 'string' && (projectsApi.SERVICE_TYPES as string[]).includes(v);

export function ManagedBookingForm() {
  const params = useLocalSearchParams<{ type?: string }>();
  const { t, locale } = useI18n();
  const theme = useTheme();
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');

  const [type, setType] = useState<projectsApi.ServiceType>(isType(params.type) ? params.type : 'NEW_INSTALLATION');
  const [sectionId, setSectionId] = useState<string | undefined>();
  const [buildingType, setBuildingType] = useState<projectsApi.ServiceBuildingType>('RESIDENTIAL');
  const [floors, setFloors] = useState(5);
  const [stops, setStops] = useState<number | undefined>();
  const [capacityKg, setCapacityKg] = useState<number | undefined>();
  const [brand, setBrand] = useState('');
  const [problem, setProblem] = useState('');
  const [city, setCity] = useState('');
  const [street, setStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.loginPhone ?? user?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState('');
  const [day, setDay] = useState<string | undefined>();
  const [slot, setSlot] = useState<projectsApi.VisitSlot | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const photos = usePhotoUploads(projectsApi.MAX_SERVICE_PHOTOS);

  const coverage = useApi((signal) => projectsApi.serviceCoverage(type, signal), [type]);
  const days = useMemo(() => upcomingDays(locale), [locale]);
  const existingElevator = type !== 'NEW_INSTALLATION';
  const section = coverage.data?.find((s) => s.sectionId === sectionId);

  if (!signedIn) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('projects.screens.newService') }} />
        <SignInPrompt message={t('projects.services.signInHint')} />
      </Screen>
    );
  }

  const submit = async () => {
    const problems: string[] = [];
    if (!sectionId) problems.push(t('projects.services.form.governorateRequired'));
    if (!city.trim()) problems.push(t('projects.services.form.cityRequired'));
    if (street.trim().length < 3) problems.push(t('projects.services.form.streetRequired'));
    if (name.trim().length < 2) problems.push(t('projects.services.form.nameRequired'));
    if (!PHONE.test(phone.trim())) problems.push(t('projects.services.form.phoneInvalid'));
    if (whatsapp.trim() && !PHONE.test(whatsapp.trim())) problems.push(t('projects.services.form.phoneInvalid'));
    if (mapUrl.trim() && !/^https?:\/\/\S+$/.test(mapUrl.trim())) problems.push(t('projects.quotes.form.urlInvalid'));
    if (photos.uploading) problems.push(t('projects.services.form.waitPhotos'));
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    setSubmitting(true);
    try {
      const created = await projectsApi.createServiceRequest({
        type,
        buildingType,
        floors,
        stops,
        capacityKg,
        existingBrand: existingElevator ? brand.trim() || undefined : undefined,
        problemDescription: problem.trim() || undefined,
        photoUrls: photos.urls.length ? photos.urls : undefined,
        sectionId: sectionId!,
        city: city.trim(),
        street: street.trim(),
        landmark: landmark.trim() || undefined,
        mapUrl: mapUrl.trim() || undefined,
        contactName: name.trim(),
        contactPhone: phone.trim(),
        whatsapp: whatsapp.trim() || undefined,
        preferredDate: day,
        preferredSlot: slot,
      });
      toast.success(t('projects.services.form.created'));
      router.replace({ pathname: '/project/services/[id]', params: { id: created.id } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.services.form.failed')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen
      scroll
      footer={
        <View style={{ gap: 4 }}>
          {section ? (
            <Text variant="caption" center>
              {t('projects.services.form.feeNote', { fee: formatMoney(section.fee, projectsApi.DEFAULT_CURRENCY, null, locale) })}
            </Text>
          ) : null}
          <Button label={t('projects.services.form.submit')} variant="electric" icon="send-outline" onPress={submit} loading={submitting} fullWidth />
        </View>
      }
    >
      <Stack.Screen options={{ title: t('projects.screens.newService') }} />
      <Text variant="caption">{t('projects.services.form.intro')}</Text>

      <ChoiceChips
        label={t('projects.services.form.type')}
        options={projectsApi.SERVICE_TYPES.map((k) => ({ key: k, label: t(`projects.services.type.${k}`) }))}
        value={type}
        onChange={(v) => {
          if (!v) return;
          setType(v);
          setSectionId(undefined); // coverage differs per service type
        }}
      />

      {coverage.loading ? (
        <Loading inline />
      ) : coverage.error ? (
        <Button label={t('projects.services.form.coverageRetry')} variant="outline" icon="refresh" onPress={coverage.reload} />
      ) : coverage.data && coverage.data.length === 0 ? (
        <Text variant="caption" tone="warning">{t('projects.services.form.noCoverage')}</Text>
      ) : (
        <ChoiceChips
          label={t('projects.services.form.governorate')}
          options={(coverage.data ?? []).map((s) => ({
            key: s.sectionId,
            label: `${localizedName(s, locale)} · ${formatMoney(s.fee, projectsApi.DEFAULT_CURRENCY, null, locale)}`,
          }))}
          value={sectionId}
          onChange={setSectionId}
        />
      )}

      <Text variant="subheading" accessibilityRole="header">{t('projects.services.form.buildingTitle')}</Text>
      <ChoiceChips
        label={t('projects.services.form.buildingType')}
        options={projectsApi.BUILDING_TYPES.map((k) => ({ key: k, label: t(`projects.services.building.${k}`) }))}
        value={buildingType}
        onChange={(v) => v && setBuildingType(v)}
      />
      <Stepper label={t('projects.services.form.floors')} value={floors} min={1} max={200} onChange={setFloors} />
      <Stepper label={`${t('projects.form.stops')} (${t('common.optional')})`} value={stops ?? Math.max(2, floors)} min={2} max={200} onChange={setStops} />
      <ChoiceChips
        label={`${t('projects.form.capacity')} (${t('common.optional')})`}
        options={CAPACITY_PRESETS.map((kg) => ({ key: String(kg), label: t('projects.units.kg', { value: kg }) }))}
        value={capacityKg ? String(capacityKg) : undefined}
        allowNone
        onChange={(v) => setCapacityKg(v ? Number(v) : undefined)}
      />
      {existingElevator ? (
        <Input label={`${t('projects.services.form.brand')} (${t('common.optional')})`} value={brand} onChangeText={setBrand} maxLength={80} />
      ) : null}
      <Input
        label={`${existingElevator ? t('projects.services.form.problem') : t('projects.services.form.details')} (${t('common.optional')})`}
        value={problem}
        onChangeText={setProblem}
        multiline
        maxLength={3000}
      />
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="label">{t('projects.services.form.photos')}</Text>
        <ImageGrid images={photos.uris} busyIndexes={photos.busyIndexes} onAdd={photos.add} onRemove={photos.remove} addLabel={t('common.media.addPhoto')} />
      </View>

      <Text variant="subheading" accessibilityRole="header">{t('projects.services.form.addressTitle')}</Text>
      <Input label={t('projects.services.form.city')} value={city} onChangeText={setCity} maxLength={80} />
      <Input label={t('projects.services.form.street')} value={street} onChangeText={setStreet} maxLength={300} />
      <Input label={`${t('projects.services.form.landmark')} (${t('common.optional')})`} value={landmark} onChangeText={setLandmark} maxLength={200} />
      <Input label={`${t('projects.quotes.form.locationUrl')} (${t('common.optional')})`} value={mapUrl} onChangeText={setMapUrl} autoCapitalize="none" keyboardType="url" ltr />

      <Text variant="subheading" accessibilityRole="header">{t('projects.services.form.contactTitle')}</Text>
      <Input label={t('projects.quotes.form.name')} value={name} onChangeText={setName} maxLength={120} />
      <Input label={t('projects.services.form.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" ltr />
      <Input label={`${t('common.whatsapp')} (${t('common.optional')})`} value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" ltr />
      <ChoiceChips label={`${t('projects.services.form.day')} (${t('common.optional')})`} options={days} value={day} allowNone onChange={setDay} />
      <ChoiceChips
        label={`${t('projects.services.form.slot')} (${t('common.optional')})`}
        options={projectsApi.VISIT_SLOTS.map((k) => ({ key: k, label: t(`projects.services.slot.${k}`) }))}
        value={slot}
        allowNone
        onChange={setSlot}
      />
    </Screen>
  );
}
