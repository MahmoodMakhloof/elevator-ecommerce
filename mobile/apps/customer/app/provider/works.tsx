/**
 * «أعمال سابقة» (v11 roles): per service a technician or company offers, a short
 * caption and up to 8 photos of past work, as proof. GET /provider/works,
 * PUT|DELETE /provider/works/:categoryId; photos go through the usual image upload
 * (uploadCompressedImage → POST /upload/image, validated server-side as our media).
 * Shown on the public profile («أعمال سابقة» grouped by service) and with every
 * offer the customer sees for that service. Admins review them during verification
 * and can hide a photo (shown here as «أخفتها الإدارة»).
 *
 * Open to verified pros, applicants and people who said they are a technician or a
 * company; others get a short explanation (403 NOT_A_PROVIDER).
 */

import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  Button,
  Card,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  ImageGrid,
  Input,
  Screen,
  SectionHeader,
  Text,
  apiErrorMessage,
  isApiError,
  localizedName,
  pickImages,
  servicesApi,
  toast,
  uploadCompressedImage,
  useApi,
  useI18n,
  useSession,
} from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { CategoryPicker } from '../../src/features/services/CategoryPicker';

type Cat = servicesApi.WorkGroup['category'];

export default function ProviderWorksScreen() {
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const works = useApi((signal) => servicesApi.myWorks(signal), [], { enabled: signedIn });
  const me = useApi((signal) => servicesApi.myProvider(signal), [], { enabled: signedIn });
  const [extra, setExtra] = useState<string[]>([]);
  const countryCode = me.data?.profile?.countryCode ?? me.data?.suggested?.countryCode ?? null;
  const cats = useApi(() => servicesApi.categories(countryCode), [countryCode], { enabled: signedIn });

  // Services shown: the ones my profile offers, the ones I already have work for, and any I add here.
  const sections = useMemo(() => {
    const out: Cat[] = [];
    const seen = new Set<string>();
    const push = (c: Cat | undefined) => {
      if (c && !seen.has(c.id)) {
        seen.add(c.id);
        out.push(c);
      }
    };
    for (const c of me.data?.profile?.categories ?? []) push(c);
    for (const w of works.data?.items ?? []) push(w.category);
    for (const id of extra) push(cats.data?.find((c) => c.id === id));
    return out;
  }, [me.data, works.data, extra, cats.data]);

  const header = <Stack.Screen options={{ title: t('provider.screens.works') }} />;
  if (!signedIn) {
    return (
      <Screen>
        {header}
        <SignInPrompt />
      </Screen>
    );
  }
  if (works.loading && !works.data) return <DetailSkeleton />;
  if (works.error && !works.data) {
    if (isApiError(works.error) && works.error.status === 403) {
      return (
        <Screen scroll>
          {header}
          <EmptyState
            icon="images-outline"
            title={t('provider.screens.works')}
            message={t('provider.works.notAllowed')}
            action={{ label: t('provider.inbox.applyNow'), onPress: () => router.push('/settings/verification') }}
          />
        </Screen>
      );
    }
    return <ErrorState error={works.error} onRetry={works.reload} />;
  }
  const data = works.data!;
  const offered = new Set(data.offeredCategoryIds);
  const hasProfile = !!me.data?.profile;

  return (
    <Screen scroll>
      {header}
      <View style={styles.gap}>
        <Text variant="caption" tone="muted">
          {t('provider.works.intro', { max: data.max })}
        </Text>
        {!hasProfile ? (
          <View style={styles.gapSm}>
            <SectionHeader title={t('provider.works.pick')} />
            <CategoryPicker
              countryCode={countryCode}
              selected={sections.map((s) => s.id)}
              onToggle={(id) => setExtra((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))}
            />
          </View>
        ) : null}
        {sections.length === 0 ? (
          <EmptyState
            icon="images-outline"
            message={t('provider.works.noServices')}
            action={hasProfile ? { label: t('provider.hub.profile'), onPress: () => router.push('/provider/edit') } : undefined}
          />
        ) : (
          sections.map((c) => (
            <WorkEditor
              key={c.id}
              category={c}
              work={data.items.find((w) => w.category.id === c.id) ?? null}
              max={data.max}
              maxCaption={data.maxCaption}
              offered={!hasProfile || offered.has(c.id)}
              onSaved={() => void works.refresh()}
            />
          ))
        )}
      </View>
    </Screen>
  );
}

function WorkEditor({
  category,
  work,
  max,
  maxCaption,
  offered,
  onSaved,
}: {
  category: Cat;
  work: servicesApi.MyWork | null;
  max: number;
  maxCaption: number;
  offered: boolean;
  onSaved: () => void;
}) {
  const { t, locale } = useI18n();
  const [caption, setCaption] = useState(work?.caption ?? '');
  const [photos, setPhotos] = useState<string[]>(work?.photos.map((p) => p.url) ?? []);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCaption(work?.caption ?? '');
    setPhotos(work?.photos.map((p) => p.url) ?? []);
  }, [work]);

  const hidden = new Set((work?.photos ?? []).filter((p) => p.hidden).map((p) => p.url));
  const dirty = caption.trim() !== (work?.caption ?? '') || photos.join('\n') !== (work?.photos.map((p) => p.url) ?? []).join('\n');
  const name = localizedName(category, locale);

  const add = async () => {
    const res = await pickImages(max - photos.length);
    if (res.status !== 'picked') return;
    setUploading(true);
    try {
      for (const img of res.images) {
        const url = await uploadCompressedImage(img);
        setPhotos((prev) => (prev.length < max && !prev.includes(url) ? [...prev, url] : prev));
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.edit.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const res = await servicesApi.saveWork(category.id, { caption: caption.trim() || null, photos });
      toast.success('deleted' in res ? t('provider.works.removed') : t('provider.works.saved'));
      onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('provider.works.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <View style={styles.gapSm}>
        <Text variant="label" accessibilityRole="header">
          {name}
        </Text>
        {!offered ? (
          <Text variant="caption" tone="muted">
            {t('provider.works.notOffered')}
          </Text>
        ) : null}
        <Input
          label={t('provider.works.caption')}
          hint={t('provider.works.captionHint')}
          value={caption}
          onChangeText={setCaption}
          maxLength={maxCaption}
          multiline
        />
        <Text variant="caption" tone="muted" tabular>
          {t('provider.works.photos', { count: photos.length, max })}
        </Text>
        {photos.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('provider.works.empty')}
          </Text>
        ) : null}
        <ImageGrid
          images={photos}
          busyIndexes={photos.map((u, i) => (hidden.has(u) ? i : -1)).filter((i) => i >= 0)}
          onRemove={(i) => setPhotos((prev) => prev.filter((_, j) => j !== i))}
          onAdd={photos.length < max ? () => void add() : undefined}
          addLabel={t('provider.works.add')}
        />
        {hidden.size > 0 ? (
          <Text variant="caption" tone="danger">
            {t('provider.works.hiddenNote')}
          </Text>
        ) : null}
        <Button
          label={t('provider.works.save')}
          variant="electric"
          fullWidth
          loading={busy}
          disabled={uploading || !dirty}
          onPress={() => void save()}
          accessibilityLabel={`${t('provider.works.save')}: ${name}`}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 16 },
  gapSm: { gap: 8 },
});
