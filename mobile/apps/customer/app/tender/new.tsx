/**
 * OWNER: agent "TENDERS". Create a tender (POST /tenders → DRAFT), then the
 * detail screen takes the creation fee. Pre-filled from the BOM tool:
 * `?fromProject=<id>` → projectsApi.tenderPrefill(id); `?fromDraft=<token>` →
 * takeTenderDraft(token) (docs/BOM_TOOL.md "Tender hand-over").
 * `?edit=<id>` edits a DRAFT / unpaid tender (PATCH /tenders/:id, while `canEdit`).
 * A guest may fill it in: the account is asked for when saving (then it saves by itself) or attaching a file.
 */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import {
  Button,
  Card,
  Chip,
  CountryPicker,
  Input,
  Screen,
  Text,
  apiErrorMessage,
  formatMoney,
  localizedName,
  normalizeDigits,
  projectsApi,
  tendersApi,
  toast,
  useCountries,
  useI18n,
  useRegions,
  useSession,
} from '@montra/core';
import { takeTenderDraft } from '../../src/features/projects/project/tenderHandoff';
import { AttachmentsPicker, ServicePicker } from '../../src/features/tenders/kit';
import { ScaleFields, scaleBody, scaleForm } from '../../src/features/services/ContractKit';
import { useRequireAuth, useSignedInAction } from '../../src/lib/auth';

const DAY = 86_400_000;

export default function NewTenderScreen() {
  const { t, locale } = useI18n();
  const { fromProject, fromDraft, edit } = useLocalSearchParams<{ fromProject?: string; fromDraft?: string; edit?: string }>();
  const editId = typeof edit === 'string' && edit ? edit : null;
  const user = useSession((s) => s.user);
  const requireAuth = useRequireAuth();
  const { data: countries } = useCountries();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [services, setServices] = useState<tendersApi.TenderService[]>([]);
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [regionId, setRegionId] = useState<string | null>(null);
  const [days, setDays] = useState('7');
  const [siteVisitNote, setSiteVisitNote] = useState('');
  const [scale, setScale] = useState(scaleForm());
  const [files, setFiles] = useState<tendersApi.TenderFile[]>([]);
  const [items, setItems] = useState<tendersApi.TenderItemInput[]>([]);
  const [sourceProjectId, setSourceProjectId] = useState<string | undefined>();
  const [fees, setFees] = useState<tendersApi.TenderFees | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; services?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const prefilled = useRef(false);
  /** The edited tender's region, restored once its country is set (the country effect clears the region). */
  const pendingRegion = useRef<string | null>(null);
  const countryRef = useRef<string | null>(null);
  const { data: regions } = useRegions(countryCode);

  useEffect(() => {
    if (countryCode || !countries?.length) return;
    const enabled = countries.filter((c) => c.isEnabled);
    setCountryCode((enabled.find((c) => c.code === user?.countryCode) ?? enabled[0])?.code ?? null);
  }, [countries, countryCode, user?.countryCode]);

  useEffect(() => {
    countryRef.current = countryCode;
    setRegionId(pendingRegion.current);
    pendingRegion.current = null;
    if (countryCode) tendersApi.fees(countryCode).then(setFees).catch(() => setFees(null));
  }, [countryCode]);

  // Edit: the owner's tender while it can still be changed.
  useEffect(() => {
    if (prefilled.current || !user || !editId) return;
    prefilled.current = true;
    tendersApi
      .get(editId)
      .then((tn) => {
        if (!tn.canEdit) {
          toast.error(t('tenders.form.notEditable'));
          router.replace({ pathname: '/tender/[id]', params: { id: tn.id } } as Href);
          return;
        }
        setTitle(tn.title);
        setDescription(tn.description ?? '');
        setServices([...new Set(tn.services.map((s) => tendersApi.canonicalService(s)).filter((s): s is tendersApi.TenderService => !!s))]);
        if (countryRef.current === tn.countryCode) setRegionId(tn.region?.id ?? null);
        else pendingRegion.current = tn.region?.id ?? null;
        setCountryCode(tn.countryCode);
        setDays(String(Math.max(1, Math.ceil((new Date(tn.deadline).getTime() - Date.now()) / DAY))));
        setSiteVisitNote(tn.siteVisitNote ?? '');
        setScale(scaleForm(tn.scale));
        setFiles(tn.files);
        setItems(tn.items.map((i) => ({ name: i.name, specs: i.specs ?? undefined, quantity: i.quantity, unit: i.unit ?? undefined })));
      })
      .catch((err) => toast.error(apiErrorMessage(err, t('tenders.form.prefillFailed'))));
  }, [user, editId, t]);

  useEffect(() => {
    if (prefilled.current || !user || (!fromProject && !fromDraft)) return;
    prefilled.current = true;
    const apply = (p: projectsApi.TenderPrefill | null) => {
      if (!p) return;
      setTitle(p.title ?? '');
      setDescription(p.description ?? '');
      setServices([...new Set((p.services ?? []).map((s) => tendersApi.canonicalService(s)).filter((s): s is tendersApi.TenderService => !!s))]);
      setItems((p.items ?? []).map((i) => ({ itemId: i.itemId, name: i.name, specs: i.specs, quantity: i.quantity, unit: i.unit })));
      setFiles((p.attachments ?? []) as tendersApi.TenderFile[]);
      setSourceProjectId(p.sourceProjectId);
    };
    if (fromProject) {
      projectsApi
        .tenderPrefill(String(fromProject), { lang: locale })
        .then(apply)
        .catch((err) => toast.error(apiErrorMessage(err, t('tenders.form.prefillFailed'))));
    } else apply(takeTenderDraft(String(fromDraft)));
  }, [user, fromProject, fromDraft, locale, t]);

  const toggle = (s: tendersApi.TenderService) => {
    setFieldErrors((e) => (e.services ? { ...e, services: undefined } : e));
    setServices((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  };

  const save = useSignedInAction(() => void send());
  const submit = () => {
    const found = {
      title: title.trim().length < 3 ? t('tenders.form.titleRequired') : undefined,
      services: services.length ? undefined : t('tenders.form.servicesRequired'),
    };
    setFieldErrors(found);
    setSubmitError(null);
    if (found.title || found.services) {
      toast.error(t('common.states.fixFields'));
      return;
    }
    save();
  };

  const send = async () => {
    if (!countryCode) return;
    const d = Math.max(1, Math.min(365, parseInt(normalizeDigits(days), 10) || 7));
    setSaving(true);
    try {
      const body = {
        title: title.trim(),
        description: description.trim() || undefined,
        services,
        countryCode,
        regionId: regionId ?? undefined,
        deadline: new Date(Date.now() + d * DAY).toISOString(),
        siteVisitNote: siteVisitNote.trim() || undefined,
        ...scaleBody(scale),
        attachments: files,
        items: items.filter((i) => i.name.trim() && i.quantity > 0),
      };
      const saved = editId ? await tendersApi.update(editId, body) : await tendersApi.create({ ...body, sourceProjectId });
      router.replace({ pathname: '/tender/[id]', params: { id: saved.id } } as Href);
    } catch (err) {
      const reason = apiErrorMessage(err, t('tenders.form.saveFailed'));
      setSubmitError(reason);
      toast.error(reason);
      setSaving(false);
    }
  };

  const enabledCountries = (countries ?? []).filter((c) => c.isEnabled);

  return (
    <Screen scroll footer={<Button label={t('tenders.form.save')} variant="electric" fullWidth loading={saving} disabled={fees?.enabled === false} onPress={submit} />}>
      <Stack.Screen options={{ title: editId ? t('tenders.screens.edit') : t('tenders.screens.new') }} />
      <Text variant="caption" tone="muted">{t('tenders.form.intro')}</Text>
      {submitError ? <Text variant="caption" tone="danger" accessibilityRole="alert">{submitError}</Text> : null}
      <Input label={t('tenders.form.title')} value={title} onChangeText={(v) => { setTitle(v); setFieldErrors((e) => (e.title ? { ...e, title: undefined } : e)); }} error={fieldErrors.title} maxLength={200} />
      <Input label={t('tenders.form.description')} value={description} onChangeText={setDescription} multiline maxLength={10000} hint={t('tenders.form.noPhones')} />

      <Text variant="label">{t('tenders.form.services')}</Text>
      <ServicePicker countryCode={countryCode} selected={services} onToggle={toggle} />
      {fieldErrors.services ? <Text variant="caption" tone="danger" accessibilityRole="alert">{fieldErrors.services}</Text> : null}
      {services.includes('SUPPLY') ? <Text variant="caption" tone="muted">{t('tenders.form.supplyHint')}</Text> : null}

      <CountryPicker countries={enabledCountries} value={countryCode} onChange={setCountryCode} mode="name" label={t('tenders.form.country')} />
      {regions?.length ? (
        <>
          <Text variant="label">{t('tenders.form.region')}</Text>
          <View style={styles.wrap}>
            {regions.map((r) => (
              <Chip key={r.id} label={localizedName(r, locale)} selected={regionId === r.id} onPress={() => setRegionId(regionId === r.id ? null : r.id)} />
            ))}
          </View>
        </>
      ) : null}
      <Input label={t('tenders.form.days')} value={days} onChangeText={(v) => setDays(normalizeDigits(v))} keyboardType="number-pad" ltr hint={t('tenders.form.daysHint')} />
      <Input label={t('tenders.form.siteVisit')} value={siteVisitNote} onChangeText={setSiteVisitNote} maxLength={2000} />
      <ScaleFields value={scale} onChange={setScale} />

      <Text variant="label">{t('tenders.form.attachments')}</Text>
      <AttachmentsPicker value={files} onChange={setFiles} beforePick={() => requireAuth()} />

      {items.length ? (
        <Card>
          <Text variant="label">{t('tenders.form.lines', { count: items.length })}</Text>
          {items.slice(0, 20).map((i, idx) => (
            <Text key={idx} variant="small">{`${i.name} — ${i.quantity} ${i.unit ?? ''}`}</Text>
          ))}
          <Button label={t('tenders.form.dropLines')} variant="ghost" size="sm" onPress={() => setItems([])} />
        </Card>
      ) : null}

      {fees ? (
        <Text variant="caption" tone="muted">
          {!fees.enabled
            ? t('tenders.form.notAvailable')
            : fees.creationFee
              ? t('tenders.form.fee', { fee: formatMoney(fees.creationFee, fees.currency ?? 'EGP', fees.currencyDecimals, locale) })
              : t('tenders.form.feeFree')}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
