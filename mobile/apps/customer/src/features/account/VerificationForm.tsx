/**
 * Apply for the technician / company badge (A-Verify): the type (unless the
 * onboarding already knows it), the country the documents were issued in (its
 * required documents come from geo proDocs), a photo per document, submit.
 * Mirrors web VerificationClient. Split in two so a screen can put the submit
 * button in its own footer: `useVerificationForm` (state + submit) and
 * `VerificationFields` (the inputs). `VerificationForm` = both, button included.
 */

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Button,
  CountryPicker,
  Icon,
  Input,
  Text,
  errorMessage,
  toast,
  useCountries,
  useI18n,
  useTheme,
  verificationApi,
  type IconName,
  type MyVerification,
  type ProDocKind,
  type ProType,
} from '@montra/core';
import { DocumentRow, type DocState } from './DocumentRow';

const TYPES: Array<{ type: ProType; icon: IconName }> = [
  { type: 'TECHNICIAN', icon: 'construct-outline' },
  { type: 'COMPANY', icon: 'business-outline' },
];

const DOC_ICON: Record<ProDocKind, IconName> = {
  NATIONAL_ID: 'card-outline',
  PROFESSION_PROOF: 'id-card-outline',
  COMMERCIAL_REGISTER: 'document-text-outline',
  TAX_CARD: 'receipt-outline',
  OTHER: 'camera-outline',
};

export interface VerificationFormState {
  type: ProType;
  setType: (t: ProType) => void;
  countryCode: string | null;
  setCountryCode: (c: string) => void;
  companyName: string;
  setCompanyName: (v: string) => void;
  companyError: string | null;
  note: string;
  setNote: (v: string) => void;
  docs: Partial<Record<ProDocKind, DocState>>;
  setDoc: (kind: ProDocKind) => (s: DocState | undefined) => void;
  required: ProDocKind[];
  optional: ProDocKind[];
  missing: ProDocKind[];
  uploading: boolean;
  canSubmit: boolean;
  submitting: boolean;
  submit: () => Promise<boolean>;
  countries: ReturnType<typeof useCountries>;
}

/** `startType`: what the account says it is (still changeable where the type is shown); without it, the last application's. */
export function useVerificationForm(mine: MyVerification, defaultCountry: string | null, startType?: ProType): VerificationFormState {
  const { t } = useI18n();
  // All countries: documents may come from a country Montra does not deliver to yet.
  const countries = useCountries(true);
  const [type, setTypeState] = useState<ProType>(startType ?? mine.latest?.type ?? 'TECHNICIAN');
  const [countryCode, setCountryState] = useState<string | null>(mine.latest?.countryCode ?? defaultCountry);
  const [companyName, setCompanyNameState] = useState(mine.latest?.companyName ?? '');
  const [note, setNote] = useState('');
  const [docs, setDocs] = useState<Partial<Record<ProDocKind, DocState>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [companyError, setCompanyError] = useState<string | null>(null);

  useEffect(() => {
    if (!countryCode && countries.data?.length) setCountryState(countries.data[0].code);
  }, [countryCode, countries.data]);

  const country = countries.data?.find((x) => x.code === countryCode);
  const required = ((country?.proDocs?.[type] ?? mine.requiredDocuments?.[type] ?? []) as ProDocKind[]).filter(Boolean);
  const optional: ProDocKind[] = required.includes('OTHER') ? [] : ['OTHER'];
  const uploading = Object.values(docs).some((d) => d?.uploading);
  const uploadedKinds = (Object.keys(docs) as ProDocKind[]).filter((k) => docs[k]?.url && (required.includes(k) || optional.includes(k)));
  const missing = required.filter((k) => !docs[k]?.url);

  const submit = async (): Promise<boolean> => {
    if (type === 'COMPANY' && companyName.trim().length < 2) {
      setCompanyError(t('market.verification.companyNameRequired'));
      return false;
    }
    if (missing.length || !uploadedKinds.length || !countryCode) {
      toast.error(t('market.verification.docsMissing'));
      return false;
    }
    setSubmitting(true);
    try {
      await verificationApi.submitVerification({
        type,
        countryCode,
        companyName: type === 'COMPANY' ? companyName.trim() : undefined,
        documents: uploadedKinds.map((kind) => ({ kind, url: docs[kind]!.url! })),
        note: note.trim() || undefined,
      });
      toast.success(t('market.verification.submitted'));
      return true;
    } catch (err) {
      toast.error(`${t('market.verification.failed')} ${errorMessage(err, t)}`);
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  return {
    type,
    // Each type and country asks for different documents.
    setType: (ty) => {
      setTypeState(ty);
      setDocs({});
    },
    countryCode,
    setCountryCode: (code) => {
      setCountryState(code);
      setDocs({});
    },
    companyName,
    setCompanyName: (v) => {
      setCompanyNameState(v);
      if (companyError) setCompanyError(null);
    },
    companyError,
    note,
    setNote,
    docs,
    setDoc: (kind) => (s) => setDocs((d) => ({ ...d, [kind]: s })),
    required,
    optional,
    missing,
    uploading,
    canSubmit: !uploading && missing.length === 0 && uploadedKinds.length > 0,
    submitting,
    submit,
    countries,
  };
}

export function VerificationFields({ form, showType = true, showNote = true }: { form: VerificationFormState; showType?: boolean; showNote?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  return (
    <View style={styles.gap}>
      {showType ? (
        <View style={styles.gap8}>
          <Text variant="label">{t('market.verification.typeLabel')}</Text>
          <View style={styles.types} accessibilityRole="radiogroup">
            {TYPES.map(({ type: ty, icon }) => {
              const active = ty === form.type;
              return (
                <Pressable
                  key={ty}
                  onPress={() => form.setType(ty)}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`market.verification.${ty}`)}
                  accessibilityState={{ checked: active }}
                  style={[
                    styles.type,
                    {
                      borderColor: active ? c.action : c.borderStrong,
                      borderWidth: active ? 2 : 1.5,
                      backgroundColor: active ? c.actionSoft : c.card,
                      borderRadius: theme.radius.lg,
                    },
                  ]}
                >
                  <Icon name={icon} size={24} color={active ? c.actionText : c.textMuted} />
                  <Text variant="label" center style={{ color: active ? c.actionText : c.text }}>
                    {t(`market.verification.${ty}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <CountryPicker
        countries={form.countries.data ?? []}
        value={form.countryCode}
        onChange={form.setCountryCode}
        label={t('market.verification.countryLabel')}
        disabled={!form.countries.data}
      />

      {form.type === 'COMPANY' ? (
        <Input
          label={t('market.verification.companyName')}
          value={form.companyName}
          maxLength={200}
          error={form.companyError}
          onChangeText={form.setCompanyName}
        />
      ) : null}

      <Text variant="subheading" accessibilityRole="header">
        {t('onboarding.verify.docsTitle')}
      </Text>
      {form.required.map((kind) => (
        <DocumentRow
          key={`${form.type}-${form.countryCode}-${kind}`}
          label={t(`market.verification.docs.${kind}`)}
          hint={t(`onboarding.verify.hints.${kind}`)}
          icon={DOC_ICON[kind]}
          state={form.docs[kind]}
          onChange={form.setDoc(kind)}
        />
      ))}
      {form.optional.map((kind) => (
        <DocumentRow
          key={`${form.type}-${form.countryCode}-${kind}`}
          label={t('market.verification.optionalDoc')}
          hint={t('onboarding.verify.hints.OTHER')}
          icon={DOC_ICON[kind]}
          state={form.docs[kind]}
          onChange={form.setDoc(kind)}
          optional
        />
      ))}
      <Text variant="small" tone="muted">
        {t('onboarding.verify.privacy')}
      </Text>

      {showNote ? <Input label={t('market.verification.note')} value={form.note} onChangeText={form.setNote} multiline maxLength={1000} /> : null}
    </View>
  );
}

interface Props {
  mine: MyVerification;
  defaultCountry: string | null;
  /** The type picked at first: what the account says it is. */
  startType?: ProType;
  onSubmitted: () => void;
}

/** Fields + the submit button (settings screen). */
export function VerificationForm({ mine, defaultCountry, startType, onSubmitted }: Props) {
  const { t } = useI18n();
  const form = useVerificationForm(mine, defaultCountry, startType);
  return (
    <View style={styles.gap}>
      <VerificationFields form={form} />
      <Button
        label={t('onboarding.verify.submit')}
        size="lg"
        fullWidth
        loading={form.submitting}
        disabled={!form.canSubmit}
        onPress={() => void form.submit().then((ok) => ok && onSubmitted())}
      />
      {form.missing.length > 0 ? (
        <Text variant="small" tone="muted" center>
          {t('market.verification.docsMissing')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  gap8: { gap: 8 },
  types: { flexDirection: 'row', gap: 12 },
  type: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, minHeight: 88 },
});
