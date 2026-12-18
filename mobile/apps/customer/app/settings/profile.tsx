/**
 * OWNER: agent "customer-market" — Name, read-only phone and email, and the
 * «متابعة الطلبات على واتساب» card (web WhatsAppLinkCard twin).
 * Only the name is editable from the app: changing the email revokes every
 * session server-side (see authApi.updateProfile), and the login phone is
 * WhatsApp-verified. v10: «ما الذي يصفك؟» (declaredRole, optional, unverified).
 * v11: declaredRole decides the Home, so saving it switches the Home right away.
 */

import { useEffect, useState } from 'react';
import { Stack, router } from 'expo-router';
import { Button, Input, Screen, authApi, errorMessage, formatPhone, toast, useI18n, useSession, type DeclaredRole } from '@montra/core';
import { DeclaredRolePicker } from '../../src/features/account/DeclaredRolePicker';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { WhatsAppUpdatesCard } from '../../src/features/account/WhatsAppUpdatesCard';

export default function SettingsProfileScreen() {
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const [name, setName] = useState(user?.name ?? '');
  const [declared, setDeclared] = useState<DeclaredRole | null>(user?.declaredRole ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.name && !name) setName(user.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.name]);
  useEffect(() => {
    setDeclared(user?.declaredRole ?? null);
  }, [user?.declaredRole]);

  const header = <Stack.Screen options={{ title: t('account.screens.profile') }} />;
  if (!signedIn || !user) {
    return (
      <Screen padded={false}>
        {header}
        <SignInPrompt context="profile" />
      </Screen>
    );
  }

  const save = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError(t('account.profile.nameTooShort'));
      return;
    }
    setSaving(true);
    try {
      const roleChanged = declared !== (user.declaredRole ?? null);
      await authApi.updateProfile({ name: trimmed, ...(roleChanged ? { declaredRole: declared } : {}) });
      // The Home follows declaredRole (v11): show the change at once, even if /auth/me is slow or offline.
      const cur = useSession.getState().user;
      if (cur) useSession.setState({ user: { ...cur, name: trimmed, declaredRole: declared } });
      await useSession.getState().refreshMe().catch(() => undefined);
      toast.success(t('account.profile.saved'));
      if (router.canGoBack()) router.back();
    } catch (err) {
      toast.error(`${t('account.profile.failed')} ${errorMessage(err, t)}`);
    } finally {
      setSaving(false);
    }
  };

  const phone = user.loginPhone ?? user.phone;
  return (
    <Screen
      scroll
      footer={
        <Button
          label={t('common.save')}
          variant="electric"
          size="lg"
          fullWidth
          loading={saving}
          disabled={name.trim() === user.name && declared === (user.declaredRole ?? null)}
          onPress={() => void save()}
        />
      }
    >
      {header}
      <Input
        label={t('account.profile.nameLabel')}
        hint={t('account.profile.nameHint')}
        value={name}
        error={error}
        maxLength={100}
        autoCapitalize="words"
        onChangeText={(v) => {
          setName(v);
          if (error) setError(null);
        }}
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <DeclaredRolePicker value={declared} onChange={setDeclared} />
      {phone ? (
        <Input label={t('account.profile.phoneLabel')} hint={t('account.profile.phoneHint')} value={formatPhone(phone)} editable={false} ltr />
      ) : null}
      {/* Web/email accounts: shown read-only (changing it revokes every session; done on the website). */}
      {user.email ? (
        <Input label={t('account.profile.emailLabel')} hint={t('account.profile.emailHint')} value={user.email} editable={false} ltr />
      ) : null}
      <WhatsAppUpdatesCard />
    </Screen>
  );
}
