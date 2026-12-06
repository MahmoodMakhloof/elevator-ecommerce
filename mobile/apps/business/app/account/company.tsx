/**
 * «بيانات الشركة»: the business profile the trader portal edits in Settings → Company
 * (frontend-trader/app/dashboard/settings/page.tsx CompanyForm), same fields and rules:
 * logo, phone, description (AR/EN), legal name, commercial record, tax ID, address,
 * city, governorate and the pickup zone. GET /traders/me, PATCH /traders/me with the
 * changed fields only (the logo only when it was replaced or removed). Both modes.
 *
 * Owner only: PATCH /traders/me is role-gated to the account user (`profile.write`,
 * docs/BUSINESS_ACCOUNT.md §3); a SALES/ACCOUNTS member sees the no-permission state.
 */

import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  Avatar,
  Button,
  Icon,
  Input,
  ListItem,
  Modal,
  NoPermission,
  Screen,
  ScreenState,
  Text,
  apiErrorMessage,
  toast,
  traderApi,
  uploadCompressedImage,
  useApi,
  useI18n,
  useSession,
  useTheme,
  type PickedImage,
} from '@montra/core';
import { Surface } from '../../src/features/business/dense/Surface';
import { space } from '../../src/features/business/dense/tokens';
import { pickPhoto } from '../../src/features/shared/pickPhoto';
import {
  COMPANY_FIELDS,
  changedFields,
  companyValues,
  validateCompany,
  type CompanyField,
  type CompanyValues,
} from '../../src/features/shared/companyForm';
import { useTeamRole } from '../../src/lib/teamRole';

export default function CompanyRoute() {
  const { t } = useI18n();
  const { role } = useTeamRole();
  if (role !== null && role !== 'OWNER') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('business.company.title') }} />
        <NoPermission message={t('business.company.ownerOnly')} />
      </Screen>
    );
  }
  return <CompanyScreen />;
}

type Picker = 'governorate' | 'pickupSectionId' | null;

function CompanyScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const refreshMe = useSession((s) => s.refreshMe);
  const profile = useApi((signal) => traderApi.getCompanyProfile(signal), []);
  const sections = useApi((signal) => traderApi.allSections(signal), []);

  const [initial, setInitial] = useState<CompanyValues | null>(null);
  const [values, setValues] = useState<CompanyValues | null>(null);
  const [storedLogo, setStoredLogo] = useState<string | null>(null);
  const [newLogo, setNewLogo] = useState<PickedImage | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<Picker>(null);

  useEffect(() => {
    if (profile.data && !initial) {
      const v = companyValues(profile.data);
      setInitial(v);
      setValues(v);
      setStoredLogo(profile.data.logo ?? null);
    }
  }, [profile.data, initial]);

  const errors = values ? validateCompany(values) : {};
  const sectionName = (s: traderApi.CoverageSection) => (locale === 'ar' ? s.nameAr || s.name : s.name || s.nameAr || '');
  const zones = sections.data ?? [];
  const pickupName = useMemo(() => {
    const id = values?.pickupSectionId;
    if (!id) return t('business.company.pickupNone');
    const z = (sections.data ?? []).find((s) => s.id === id);
    return z ? (locale === 'ar' ? z.nameAr || z.name : z.name || z.nameAr || '') : t('business.company.pickupUnknown');
  }, [values?.pickupSectionId, sections.data, locale, t]);

  const set = (key: CompanyField, value: string) => setValues((v) => (v ? { ...v, [key]: value } : v));

  const chooseLogo = async () => {
    const picked = await pickPhoto(t('business.company.logo'));
    if (!picked) return;
    setNewLogo(picked);
    setLogoRemoved(false);
  };

  const removeLogo = () => {
    setNewLogo(null);
    setLogoRemoved(Boolean(storedLogo));
  };

  const save = async () => {
    if (!values || !initial) return;
    if (Object.keys(validateCompany(values)).length) {
      setShowErrors(true);
      return;
    }
    const payload: traderApi.CompanyProfileInput = changedFields(initial, values);
    setSaving(true);
    try {
      if (newLogo) {
        try {
          payload.logo = await uploadCompressedImage(newLogo);
        } catch (err) {
          toast.error(apiErrorMessage(err, t('business.company.logoUploadFailed')));
          return;
        }
      } else if (logoRemoved) {
        payload.logo = null;
      }
      if (Object.keys(payload).length === 0) {
        toast.info(t('business.company.noChanges'));
        return;
      }
      const updated = await traderApi.updateCompanyProfile(payload);
      setStoredLogo(updated && 'logo' in updated ? (updated.logo ?? null) : payload.logo !== undefined ? payload.logo : storedLogo);
      setNewLogo(null);
      setLogoRemoved(false);
      setInitial(values);
      setShowErrors(false);
      toast.success(t('business.company.saved'));
      // Header name / logo in «حسابي» and the inbox come from the session profile.
      void refreshMe().catch(() => undefined);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('business.company.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const logoUri = newLogo ? newLogo.uri : logoRemoved ? null : storedLogo;
  const logoHint = logoRemoved
    ? t('business.company.logoWillBeRemoved')
    : newLogo
      ? t('business.company.logoWillBeUploaded')
      : t('business.company.logoHint');
  const err = (key: CompanyField) => (showErrors && errors[key] ? t(errors[key]!, { min: 2 }) : undefined);

  const field = (key: CompanyField, opts: { multiline?: boolean; ltr?: boolean; keyboard?: 'phone-pad'; autoComplete?: 'tel' | 'organization' | 'street-address'; placeholder?: string } = {}) => (
    <Input
      key={key}
      label={t(`business.company.fields.${key}`)}
      value={values?.[key] ?? ''}
      onChangeText={(v: string) => set(key, v)}
      error={err(key)}
      multiline={opts.multiline}
      ltr={opts.ltr}
      keyboardType={opts.keyboard}
      autoComplete={opts.autoComplete}
      placeholder={opts.placeholder}
      maxLength={COMPANY_FIELDS[key].max}
    />
  );

  return (
    <Screen
      scroll
      refreshing={profile.refreshing}
      onRefresh={profile.refresh}
      footer={values ? <Button label={t('business.company.save')} icon="checkmark" variant="electric" size="lg" fullWidth loading={saving} onPress={() => void save()} /> : undefined}
    >
      <Stack.Screen options={{ title: t('business.company.title') }} />
      <ScreenState loading={profile.loading} error={profile.error} onRetry={profile.reload} skeleton="detail">
        {values ? (
          <>
            <Text variant="caption" tone="muted">
              {t('business.company.intro')}
            </Text>

            <Surface>
              <View style={styles.logoRow}>
                <Avatar name={values.companyName || profile.data?.companyName} uri={logoUri} size={64} square />
                <View style={styles.flex}>
                  <Text variant="label">{t('business.company.logo')}</Text>
                  <Text variant="small" tone="muted">
                    {logoHint}
                  </Text>
                  <View style={styles.logoActions}>
                    <Button
                      label={logoUri ? t('business.company.logoChange') : t('business.company.logoUpload')}
                      icon="image-outline"
                      size="sm"
                      variant="outline"
                      onPress={() => void chooseLogo()}
                    />
                    {logoRemoved ? (
                      <Button label={t('business.company.logoUndo')} icon="arrow-undo-outline" size="sm" variant="ghost" onPress={() => setLogoRemoved(false)} />
                    ) : logoUri ? (
                      <Button label={t('business.company.logoRemove')} icon="trash-outline" size="sm" variant="ghost" onPress={removeLogo} />
                    ) : null}
                  </View>
                </View>
              </View>
            </Surface>

            <Text variant="label" style={styles.sectionTitle}>
              {t('business.company.contactTitle')}
            </Text>
            {field('phone', { ltr: true, keyboard: 'phone-pad', autoComplete: 'tel' })}
            {field('descriptionAr', { multiline: true, placeholder: t('business.company.descriptionPlaceholder') })}
            {field('description', { multiline: true, ltr: true, placeholder: t('business.company.descriptionPlaceholder') })}

            <Text variant="label" style={styles.sectionTitle}>
              {t('business.company.legalTitle')}
            </Text>
            <View style={[styles.note, { backgroundColor: c.background }]}>
              <Icon name="information-circle-outline" size={18} color={c.textMuted} />
              <Text variant="small" tone="muted" style={styles.flex}>
                {t('business.company.legalNote')}
              </Text>
            </View>
            {field('companyName', { autoComplete: 'organization' })}
            {field('commercialRecord', { ltr: true })}
            {field('taxId', { ltr: true })}

            <Text variant="label" style={styles.sectionTitle}>
              {t('business.company.addressTitle')}
            </Text>
            {field('address', { autoComplete: 'street-address' })}
            {field('city')}
            {zones.length > 0 ? (
              <Surface padded={false}>
                <ListItem
                  leading="location-outline"
                  title={t('business.company.fields.governorate')}
                  subtitle={values.governorate || t('business.company.pickupNone')}
                  chevron
                  onPress={() => setPicker('governorate')}
                />
              </Surface>
            ) : (
              field('governorate')
            )}
            <Surface padded={false}>
              <ListItem
                leading="cube-outline"
                title={t('business.company.fields.pickupSectionId')}
                subtitle={sections.error ? t('business.company.pickupLoadFailed') : pickupName}
                chevron={!sections.error}
                onPress={sections.error ? () => void sections.reload() : zones.length ? () => setPicker('pickupSectionId') : undefined}
              />
            </Surface>
            <Text variant="small" tone="muted">
              {sections.error ? t('business.company.pickupRetry') : t('business.company.pickupHint')}
            </Text>

            <Modal
              visible={picker !== null}
              onClose={() => setPicker(null)}
              title={picker ? t(`business.company.fields.${picker}`) : undefined}
            >
              <OptionRow
                label={t('business.company.pickupNone')}
                selected={picker === 'governorate' ? !values.governorate : !values.pickupSectionId}
                onPress={() => {
                  if (picker) set(picker, '');
                  setPicker(null);
                }}
              />
              {zones.map((s) => {
                const value = picker === 'governorate' ? s.nameAr || s.name : s.id;
                const current = picker === 'governorate' ? values.governorate : values.pickupSectionId;
                return (
                  <OptionRow
                    key={s.id}
                    label={sectionName(s)}
                    selected={current === value}
                    onPress={() => {
                      if (picker) set(picker, value);
                      setPicker(null);
                    }}
                  />
                );
              })}
            </Modal>
          </>
        ) : null}
      </ScreenState>
    </Screen>
  );
}

function OptionRow({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.option, { borderBottomColor: c.divider, backgroundColor: pressed ? c.background : 'transparent' }]}
    >
      <Text variant="body" style={styles.flex}>
        {label}
      </Text>
      {selected ? <Icon name="checkmark" size={20} color={c.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: space.s16 },
  logoActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s8, marginTop: space.s8 },
  sectionTitle: { marginTop: space.s8 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s8, padding: space.s12, borderRadius: 12 },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: space.s4, borderBottomWidth: 1, gap: space.s8 },
});
