/**
 * A-Profile «عرّفنا بنفسك» (onboarding step 3, new accounts only): the name a
 * trader sees once the customer contacts them (PATCH /auth/me). Then PRO
 * verification for technicians/companies (step 4), or done.
 * Not built (no API yet): profile photo, governorate, specialties chips — see the V2 report.
 * Android back is blocked with an explanation (a signed-in account without a name is not left behind).
 * v10: «ما الذي يصفك؟» (declaredRole, optional) prefilled from the role picked on
 * A-Welcome; a change also updates that choice (it shapes the Home and step 4).
 * Params: `returnTo`, `from`, `role`.
 */

import { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Input, authApi, errorMessage, useI18n, useSession, type DeclaredRole, useMarketCopy } from '@montra/core';
import { DeclaredRolePicker } from '../../src/features/account/DeclaredRolePicker';
import { finish, goStep, type FlowParams } from '../../src/features/onboarding/flow';
import { OnboardingHeading, OnboardingLayout } from '../../src/features/onboarding/OnboardingLayout';
import { isProRole, onboardingTotal, parseRole, useAppRole } from '../../src/features/onboarding/role';
import { useHardwareBack } from '../../src/features/onboarding/useHardwareBack';

export default function OnboardingProfileScreen() {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const params = useLocalSearchParams<{ returnTo?: string; from?: string; role?: string }>();
  const flow: FlowParams = { returnTo: params.returnTo, from: params.from };
  const role = parseRole(params.role) ?? useAppRole.getState().chosen;
  const user = useSession((s) => s.user);
  const [name, setName] = useState(user?.name ?? '');
  const [declared, setDeclared] = useState<DeclaredRole | null>(user?.declaredRole ?? role ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // The account already exists: Android back must not close the modal on a nameless user.
  useHardwareBack(() => {
    if (!saving) Alert.alert(t('onboarding.profile.backTitle'), t('onboarding.profile.backBody'), [{ text: t('common.ok') }]);
    return true;
  });

  const next = () => {
    const effective = declared ?? role;
    return isProRole(effective) ? goStep('verify', flow, effective) : finish(flow);
  };

  const save = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError(t('account.profile.nameTooShort'));
      return;
    }
    const roleChanged = declared !== (user?.declaredRole ?? null);
    if (declared && declared !== useAppRole.getState().chosen) useAppRole.getState().choose(declared);
    if (trimmed === user?.name && !roleChanged) {
      next();
      return;
    }
    setSaving(true);
    try {
      await authApi.updateProfile({ name: trimmed, ...(roleChanged ? { declaredRole: declared } : {}) });
      await useSession.getState().refreshMe().catch(() => undefined);
      next();
    } catch (err) {
      setError(`${t('account.profile.failed')} ${errorMessage(err, t)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingLayout
      step={{ n: 3, total: onboardingTotal(role) }}
      footer={<Button label={t('onboarding.profile.continue')} size="lg" fullWidth loading={saving} onPress={() => void save()} />}
    >
      <OnboardingHeading title={t('onboarding.profile.title')} body={mt('onboarding.profile.body')} />
      <Input
        label={t('onboarding.profile.nameLabel')}
        value={name}
        error={error}
        maxLength={100}
        autoFocus
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="done"
        onChangeText={(v) => {
          setName(v);
          if (error) setError(null);
        }}
        onSubmitEditing={() => void save()}
      />
      <DeclaredRolePicker value={declared} onChange={setDeclared} />
    </OnboardingLayout>
  );
}
