/** «تقرير الزيارة»: findings, work done, parts, labour, visit fee, photos (PUT /provider/instant/:id/report). */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Button, Card, ErrorState, ImageGrid, Input, Screen, Text, apiErrorMessage, formatMoney, normalizeDigits, pickImages, servicesApi, toast, uploadCompressedImage, useApi, useI18n } from '@montra/core';
import { signedInOnly } from '../../../../src/components/signedInOnly';

const MAX_PHOTOS = 6;
const MAX_PARTS = 30;
const toNum = (s: string): number => {
  const n = Number(normalizeDigits(s).replace(/,/g, '').trim());
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function InstantReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const job = useApi((signal) => servicesApi.instantJob(String(id), signal), [id]);
  const [findings, setFindings] = useState('');
  const [workDone, setWorkDone] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [parts, setParts] = useState<Array<{ name: string; qty: string; unitPrice: string }>>([]);
  const [labour, setLabour] = useState('');
  const [visitFee, setVisitFee] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    const r = job.data?.report;
    if (!r || filled) return;
    setFilled(true);
    setFindings(r.findings);
    setWorkDone(r.workDone ?? '');
    setRecommendations(r.recommendations ?? '');
    setPhotos(r.photos);
    setParts(r.parts.map((p) => ({ name: p.name, qty: String(p.qty), unitPrice: String(p.unitPrice) })));
    setLabour(r.labour ? String(r.labour) : '');
    setVisitFee(r.visitFee ? String(r.visitFee) : '');
  }, [job.data?.report, filled]);

  const total = parts.reduce((a, p) => a + (Number(normalizeDigits(p.qty)) || 0) * toNum(p.unitPrice), 0) + toNum(labour) + toNum(visitFee);
  const currency = job.data?.country.currency ?? 'EGP';
  const decimals = job.data?.country.currencyDecimals ?? 2;

  const addPhotos = async () => {
    const res = await pickImages(MAX_PHOTOS - photos.length);
    if (res.status !== 'picked') return;
    setUploading(true);
    try {
      for (const img of res.images) {
        const url = await uploadCompressedImage(img);
        setPhotos((prev) => [...prev, url].slice(0, MAX_PHOTOS));
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.request.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (findings.trim().length < 2) return toast.error(t('services.instant.provider.report.needFindings'));
    for (const p of parts) {
      if (!p.name.trim() || !(Number(normalizeDigits(p.qty)) >= 1)) return toast.error(t('services.instant.provider.report.badParts'));
    }
    setBusy(true);
    try {
      await servicesApi.instantReport(String(id), {
        findings: findings.trim(),
        workDone: workDone.trim() || undefined,
        recommendations: recommendations.trim() || undefined,
        photos: photos.length ? photos : undefined,
        parts: parts.length ? parts.map((p) => ({ name: p.name.trim(), qty: Math.round(Number(normalizeDigits(p.qty))), unitPrice: toNum(p.unitPrice) })) : undefined,
        labour: toNum(labour) || undefined,
        visitFee: toNum(visitFee) || undefined,
      });
      toast.success(t('services.instant.provider.report.sent'));
      router.back();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('services.instant.provider.report.failed')));
    } finally {
      setBusy(false);
    }
  };

  if (job.error && !job.data) return <Screen padded={false}><ErrorState error={job.error} onRetry={job.reload} /></Screen>;

  const R = (k: string) => t(`services.instant.provider.report.${k}`);
  return (
    <Screen scroll>
      <Stack.Screen options={{ title: R('title') }} />
      <View style={styles.gap}>
        <Input label={R('findings')} value={findings} onChangeText={setFindings} multiline maxLength={4000} />
        <Input label={R('workDone')} value={workDone} onChangeText={setWorkDone} multiline maxLength={4000} />
        <Input label={R('recommendations')} value={recommendations} onChangeText={setRecommendations} multiline maxLength={4000} />
        <Text variant="label">{R('photos')}</Text>
        <ImageGrid
          images={photos}
          onRemove={(i) => setPhotos((prev) => prev.filter((_, j) => j !== i))}
          onAdd={photos.length < MAX_PHOTOS ? () => void addPhotos() : undefined}
          addLabel={R('addPhoto')}
          busyIndexes={uploading ? [photos.length] : undefined}
        />
        <Text variant="label">{R('parts')}</Text>
        {parts.map((p, i) => (
          <Card key={i} style={styles.gap}>
            <Input label={R('partName')} value={p.name} onChangeText={(v) => setParts((a) => a.map((x, j) => (j === i ? { ...x, name: v } : x)))} maxLength={120} />
            <View style={styles.row}>
              <Input label={R('qty')} value={p.qty} onChangeText={(v) => setParts((a) => a.map((x, j) => (j === i ? { ...x, qty: v } : x)))} keyboardType="number-pad" ltr containerStyle={styles.flex} />
              <Input label={R('unitPrice')} value={p.unitPrice} onChangeText={(v) => setParts((a) => a.map((x, j) => (j === i ? { ...x, unitPrice: v } : x)))} keyboardType="decimal-pad" ltr containerStyle={styles.flex} />
            </View>
            <Button label={t('common.cancel')} variant="ghost" size="sm" icon="trash-outline" onPress={() => setParts((a) => a.filter((_, j) => j !== i))} />
          </Card>
        ))}
        {parts.length < MAX_PARTS ? <Button label={R('addPart')} variant="outline" icon="add-circle-outline" onPress={() => setParts((a) => [...a, { name: '', qty: '1', unitPrice: '' }])} /> : null}
        <View style={styles.row}>
          <Input label={R('labour')} value={labour} onChangeText={setLabour} keyboardType="decimal-pad" ltr containerStyle={styles.flex} />
          <Input label={R('visitFee')} value={visitFee} onChangeText={setVisitFee} keyboardType="decimal-pad" ltr containerStyle={styles.flex} />
        </View>
        <View style={styles.between}>
          <Text variant="label">{R('total')}</Text>
          <Text variant="label">{formatMoney(total, currency, decimals, locale)}</Text>
        </View>
        <Button label={R('send')} size="lg" variant="electric" fullWidth loading={busy} disabled={uploading} onPress={() => void submit()} />
      </View>
    </Screen>
  );
}

export default signedInOnly('provider.screens.job', InstantReportScreen);

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
});
