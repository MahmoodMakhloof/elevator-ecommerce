/**
 * Apply for the technician / company badge: pick the type, the country the
 * documents were issued in (its required documents come from geo proDocs),
 * photograph each document, submit. Mirrors web VerificationClient.
 */

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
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
  type MyVerification,
  type ProDocKind,
  type ProType,
} from '@montra/core';
import { DocumentRow, type DocState } from './DocumentRow';

interface Props {
  mine: MyVerification;
  defaultCountry: string | null;
  onSubmitted: () => void;
}

const TYPES: Array<{ type: ProType; icon: 'construct-outline' | 'business-outline' }> = [
  { type: 'TECHNICIAN', icon: 'construct-outline' },
  { type: 'COMPANY', icon: 'business-outline' },
];

export function VerificationForm({ mine, defaultCountry, onSubmitted }: Props) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  // All countries: documents may come from a country Montra does not deliver to yet.
  const countries = useCountries(true);
  const [type, setType] = useState<ProType>(mine.latest?.type ?? 'TECHNICIAN');
  const [countryCode, setCountryCode] = useState<string | null>(mine.latest?.countryCode ?? defaultCountry);
  const [companyName, setCompanyName] = useState(mine.latest?.companyName ?? '');
  const [note, setNote] = useState('');
  const [docs, setDocs] = useState<Partial<Record<ProDocKind, DocState>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [companyError, setCompanyError] = useState<string | null>(null);

  useEffect(() => {
    if (!countryCode && countries.data?.length) setCountryCode(countries.data[0].code);
  }, [countryCode, countries.data]);

  const country = countries.data?.find((x) => x.code === countryCode);
  const required = ((country?.proDocs?.[type] ?? mine.requiredDocuments?.[type] ?? []) as ProDocKind[]).filter(Boolean);
  const optional: ProDocKind[] = required.includes('OTHER') ? [] : ['OTHER'];
  const uploading = Object.values(docs).some((d) => d?.uploading);
  const uploadedKinds = (Object.keys(docs) as ProDocKind[]).filter((k) => docs[k]?.url && (required.includes(k) || optional.includes(k)));
  const missing = required.filter((k) => !docs[k]?.url);

  const setDoc = (kind: ProDocKind) => (s: DocState | undefined) => setDocs((d) => ({ ...d, [kind]: s }));

  const submit = async () => {
    if (type === 'COMPANY' && companyName.trim().length < 2) {
      setCompanyError(t('market.verification.companyNameRequired'));
      return;
    }
    if (missing.length || !uploadedKinds.length || !countryCode) {
      toast.error(t('market.verification.docsMissing'));
      return;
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
      onSubmitted();
    } catch (err) {
      toast.error(`${t('market.verification.failed')} ${errorMessage(err, t)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <View style={styles.gap}>
        <Text variant="label">{t('market.verification.typeLabel')}</Text>
        <View style={styles.types}>
          {TYPES.map(({ type: ty, icon }) => {
            const active = ty === type;
            return (
              <Pressable
                key={ty}
                onPress={() => {
                  setType(ty);
                  setDocs({}); // each type asks for different documents
                }}
                accessibilityRole="radio"
                accessibilityLabel={t(`market.verification.${ty}`)}
                accessibilityState={{ checked: active }}
                style={[
                  styles.type,
                  {
                    borderColor: active ? c.electric : c.border,
                    backgroundColor: active ? c.accent : c.card,
                    borderRadius: theme.radius.md,
                  },
                ]}
              >
                <Icon name={icon} size={28} color={active ? c.electric : c.textMuted} />
                <Text variant="label" center style={{ color: active ? c.electric : c.text }}>
                  {t(`market.verification.${ty}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <CountryPicker
          countries={countries.data ?? []}
          value={countryCode}
          onChange={(code) => {
            setCountryCode(code);
            setDocs({});
          }}
          label={t('market.verification.countryLabel')}
          disabled={!countries.data}
        />

        {type === 'COMPANY' ? (
          <Input
            label={t('market.verification.companyName')}
            value={companyName}
            maxLength={200}
            error={companyError}
            onChangeText={(v) => {
              setCompanyName(v);
              if (companyError) setCompanyError(null);
            }}
          />
        ) : null}

        <Text variant="label">{t('market.verification.docsLabel')}</Text>
        {required.map((kind) => (
          <DocumentRow key={`${type}-${countryCode}-${kind}`} label={t(`market.verification.docs.${kind}`)} state={docs[kind]} onChange={setDoc(kind)} />
        ))}
        {optional.map((kind) => (
          <DocumentRow
            key={`${type}-${countryCode}-${kind}`}
            label={t('market.verification.optionalDoc')}
            state={docs[kind]}
            onChange={setDoc(kind)}
            optional
          />
        ))}
        <View style={styles.privacy}>
          <Icon name="lock-closed-outline" size={14} color={c.textMuted} />
          <Text variant="small" style={styles.flex}>
            {t('market.verification.privacy')}
          </Text>
        </View>

        <Input label={t('market.verification.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />

        <Button
          label={t('market.verification.submit')}
          variant="electric"
          size="lg"
          icon="send"
          fullWidth
          loading={submitting}
          disabled={uploading || missing.length > 0 || uploadedKinds.length === 0}
          onPress={() => void submit()}
        />
        {missing.length > 0 ? (
          <Text variant="small" center>
            {t('market.verification.docsMissing')}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  types: { flexDirection: 'row', gap: 10 },
  type: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, padding: 12, minHeight: 96 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
});
