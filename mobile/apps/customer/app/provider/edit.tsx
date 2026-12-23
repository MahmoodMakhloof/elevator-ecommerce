/**
 * OWNER: agent "PROVIDERS". Create or edit my public provider profile
 * (PUT /provider/profile): name, logo, bio, services, country + regions (or the
 * whole country), brands, years, portfolio photos, and the pause switch.
 * Saving also puts the matching open jobs in my inbox (server backfill).
 * v11: «خدمات أخرى» asks which (otherServices, free text); a link opens «أعمال سابقة»
 * (proof photos per service, app/provider/works.tsx).
 */

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { CategoryPicker } from '../../src/features/services/CategoryPicker';
import {
  Avatar,
  Button,
  Chip,
  CountryPicker,
  ErrorState,
  ImageGrid,
  Input,
  DetailSkeleton, Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  localizedName,
  normalizeDigits,
  pickImages,
  servicesApi,
  toast,
  uploadCompressedImage,
  useApi,
  useCountries,
  useI18n,
  useRegions,
  useSession,
} from '@montra/core';
import { signedInOnly } from '../../src/components/signedInOnly';

function ProviderEditScreen() {
  const { t, locale } = useI18n();
  const me = useApi((signal) => servicesApi.myProvider(signal), []);
  const countries = useCountries();
  const [ready, setReady] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [logo, setLogo] = useState<string | null>(null);
  const [bio, setBio] = useState('');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [countryCode, setCountryCode] = useState('EG');
  const [whole, setWhole] = useState(false);
  const [regionIds, setRegionIds] = useState<string[]>([]);
  const [brands, setBrands] = useState('');
  const [years, setYears] = useState('');
  const [portfolio, setPortfolio] = useState<string[]>([]);
  const [accepting, setAccepting] = useState(true);
  const [otherServices, setOtherServices] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const regions = useRegions(countryCode);
  const cats = useApi(() => servicesApi.categories(countryCode), [countryCode]);
  const otherId = cats.data?.find((c) => c.slug === servicesApi.OTHER_CATEGORY_SLUG)?.id ?? null;
  const offersOther = !!otherId && categoryIds.includes(otherId);

  useEffect(() => {
    const d = me.data;
    if (!d || ready) return;
    const p = d.profile;
    if (p) {
      setDisplayName(p.displayName);
      setLogo(p.logo);
      setBio(p.bio ?? '');
      setCategoryIds(p.categories.map((c) => c.id));
      setCountryCode(p.countryCode);
      setWhole(p.coversWholeCountry);
      setRegionIds(p.regions.map((r) => r.id));
      setBrands(p.brands.join(', '));
      setYears(p.yearsExperience != null ? String(p.yearsExperience) : '');
      setPortfolio(p.portfolio);
      setAccepting(p.acceptingJobs);
      setOtherServices(p.otherServices ?? '');
    } else if (d.suggested) {
      setDisplayName(d.suggested.displayName);
      setCountryCode(d.suggested.countryCode);
    }
    setReady(true);
  }, [me.data, ready]);

  if (me.loading && !me.data) return <DetailSkeleton />;
  if (me.error || !me.data) return <ErrorState error={me.error} onRetry={me.reload} />;

  const upload = async (max: number, onUrl: (url: string) => void) => {
    const res = await pickImages(max);
    if (res.status !== 'picked') return;
    setUploading(true);
    try {
      for (const img of res.images) onUrl(await uploadCompressedImage(img));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.edit.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    if (displayName.trim().length < 2) return toast.error(t('provider.edit.nameRequired'));
    if (!categoryIds.length) return toast.error(t('provider.edit.servicesRequired'));
    if (!whole && !regionIds.length) return toast.error(t('provider.edit.regionsRequired'));
    if (offersOther && otherServices.trim().length < 2) return toast.error(t('provider.edit.otherServicesRequired'));
    setBusy(true);
    try {
      const y = parseInt(normalizeDigits(years), 10);
      await servicesApi.saveProfile({
        displayName: displayName.trim(),
        logo: logo ?? undefined,
        bio: bio.trim() || undefined,
        countryCode,
        coversWholeCountry: whole,
        regionIds: whole ? [] : regionIds,
        categoryIds,
        brands: brands
          .split(/[,،]/)
          .map((b) => b.trim())
          .filter(Boolean),
        yearsExperience: Number.isFinite(y) && y >= 0 ? y : undefined,
        portfolio,
        acceptingJobs: accepting,
        otherServices: offersOther ? otherServices.trim() : '',
      });
      toast.success(t('provider.edit.saved'));
      // The first save makes the account a provider: Home, «طلباتي» and the tenders read it from the account.
      void useSession.getState().refreshMe().catch(() => undefined);
      // Back to where the card was; opened from a notification there is nothing behind, so to the jobs.
      if (router.canGoBack()) router.back();
      else router.replace('/provider');
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.job.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('provider.screens.edit') }} />
      <View style={styles.gap}>
        <View style={styles.row}>
          <Avatar name={displayName} uri={logo} size={64} />
          <Button label={t('provider.edit.changeLogo')} variant="outline" size="sm" loading={uploading} onPress={() => void upload(1, setLogo)} />
        </View>
        <Input label={t('provider.edit.displayName')} value={displayName} onChangeText={setDisplayName} maxLength={150} />
        <Input label={t('provider.edit.bio')} hint={t('provider.edit.bioHint')} value={bio} onChangeText={setBio} multiline maxLength={2000} />

        <SectionHeader title={t('provider.edit.services')} />
        <CategoryPicker countryCode={countryCode} selected={categoryIds} onToggle={(id) => setCategoryIds((prev) => toggle(prev, id))} />
        {offersOther ? (
          <Input
            label={t('provider.edit.otherServices')}
            hint={t('provider.edit.otherServicesHint')}
            value={otherServices}
            onChangeText={setOtherServices}
            maxLength={200}
          />
        ) : null}
        <Button label={t('provider.edit.worksLink')} variant="outline" icon="images-outline" fullWidth onPress={() => router.push('/provider/works')} />

        <CountryPicker
          countries={countries.data ?? []}
          value={countryCode}
          label={t('provider.edit.country')}
          onChange={(c) => {
            setCountryCode(c);
            setRegionIds([]);
          }}
        />
        <Chip label={t('provider.edit.wholeCountry')} icon="globe-outline" selected={whole} onPress={() => setWhole((v) => !v)} />
        {!whole ? (
          <>
            <Text variant="label">{t('provider.edit.regions')}</Text>
            <ScrollView horizontal={false} contentContainerStyle={styles.wrap}>
              {(regions.data ?? []).map((r) => (
                <Chip key={r.id} label={localizedName(r, locale)} selected={regionIds.includes(r.id)} onPress={() => setRegionIds((prev) => toggle(prev, r.id))} />
              ))}
            </ScrollView>
          </>
        ) : null}

        <Input label={t('provider.edit.brands')} placeholder={t('provider.edit.brandsPlaceholder')} value={brands} onChangeText={setBrands} ltr />
        <Input label={t('provider.edit.years')} value={years} onChangeText={setYears} keyboardType="number-pad" ltr />

        <Text variant="label">{t('provider.edit.portfolio')}</Text>
        <ImageGrid
          images={portfolio}
          onRemove={(i) => setPortfolio((prev) => prev.filter((_, j) => j !== i))}
          onAdd={
            portfolio.length < servicesApi.MAX_PORTFOLIO
              ? () => void upload(servicesApi.MAX_PORTFOLIO - portfolio.length, (u) => setPortfolio((prev) => [...prev, u].slice(0, servicesApi.MAX_PORTFOLIO)))
              : undefined
          }
          addLabel={t('provider.edit.addPhoto')}
        />
        {me.data.profile ? (
          <Chip label={t('provider.profile.accepting')} icon="checkmark-circle-outline" selected={accepting} onPress={() => setAccepting((v) => !v)} />
        ) : null}
        <Button label={t('provider.edit.save')} size="lg" variant="electric" fullWidth loading={busy} disabled={uploading} onPress={() => void save()} />
      </View>
    </Screen>
  );
}

export default signedInOnly('provider.screens.edit', ProviderEditScreen);

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
