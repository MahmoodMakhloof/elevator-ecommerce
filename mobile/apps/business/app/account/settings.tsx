/**
 * OWNER: agent "business-factory-shared" — Account › الإعدادات, in the trader
 * portal's order (Settings: account · security · preferences):
 *   profile (name) · email (change, password-confirmed) · sign-in phone ·
 *   security (change password) · preferences (language, appearance,
 *   notification sound) · Excel (trader mode, owner + SALES) · legal / delete ·
 *   sign out.
 * Email and password changes revoke every session server-side; the cards sign
 * in again with the new credentials (src/features/account/settings/renewSession.ts).
 * Switching between Arabic and English flips the layout direction, which
 * restarts the app (handled by core's setLocale).
 */

import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  apiErrorMessage,
  authApi,
  Button,
  Card,
  DetailSkeleton,
  formatPhone,
  Input,
  Screen,
  SectionHeader,
  Text,
  toast,
  useI18n,
  useSession,
} from '@montra/core';
import { InfoRow } from '../../src/features/shared/InfoRow';
import { confirmSignOut } from '../../src/features/shared/signOut';
import { LegalLinks } from '../../src/features/account/LegalLinks';
import { EmailCard } from '../../src/features/account/settings/EmailCard';
import { PasswordCard } from '../../src/features/account/settings/PasswordCard';
import { PreferencesCard } from '../../src/features/account/settings/PreferencesCard';
import { ExcelCard } from '../../src/features/account/settings/ExcelCard';
import { useBusinessMode } from '../../src/lib/mode';
import { canSeeWork, useTeamRole } from '../../src/lib/teamRole';

export default function AccountSettingsScreen() {
  const { t } = useI18n();
  const mode = useBusinessMode();
  const { role } = useTeamRole();
  const user = useSession((s) => s.user);
  const profile = useSession((s) => s.traderProfile);
  const refreshMe = useSession((s) => s.refreshMe);
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    setName(user?.name ?? '');
  }, [user?.name]);

  const saveName = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(t('shared.settings.nameRequired'));
      return;
    }
    setNameError(null);
    setSaving(true);
    try {
      await authApi.updateProfile({ name: trimmed });
      await refreshMe().catch(() => undefined);
      toast.success(t('shared.settings.nameSaved'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('shared.settings.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  // The signed-in layout guarantees a session; this only covers the moment a
  // refresh replaces it (shape of the screen instead of a blank page).
  if (!user) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('shared.screens.settings') }} />
        <DetailSkeleton blocks={3} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('shared.screens.settings') }} />

      <Card style={styles.card}>
        <SectionHeader title={t('shared.settings.profile')} />
        <Input label={t('shared.settings.nameLabel')} value={name} onChangeText={setName} maxLength={100} autoComplete="name" error={nameError} />
        <Button
          label={t('shared.settings.saveName')}
          variant="outline"
          loading={saving}
          disabled={!name.trim() || name.trim() === user.name}
          onPress={saveName}
        />
        {profile?.companyName ? <InfoRow label={t('shared.settings.company')} value={profile.companyName} /> : null}
      </Card>

      <EmailCard />

      <Card style={styles.card}>
        <SectionHeader title={t('shared.settings.loginPhone')} />
        <Text variant="bodyStrong" style={styles.ltr}>
          {user.loginPhone ? formatPhone(user.loginPhone) : t('shared.settings.noLoginPhone')}
        </Text>
        <Button
          label={user.loginPhone ? t('shared.settings.changePhone') : t('shared.settings.linkPhone')}
          variant="outline"
          icon="logo-whatsapp"
          onPress={() => router.push('/account/link-phone')}
        />
      </Card>

      <PasswordCard />

      <PreferencesCard />

      {mode === 'trader' && canSeeWork(role) ? <ExcelCard /> : null}

      {/* Legal + self-service deletion (App Store 5.1.1(v) / Google Play) — owner: ACCOUNT */}
      <Card style={styles.card}>
        <SectionHeader title={t('shared.legal.title')} />
        <LegalLinks />
        <Button
          label={t('common.deleteAccount.title')}
          variant="ghost"
          icon="trash-outline"
          accessibilityLabel={t('common.deleteAccount.title')}
          onPress={() => router.push('/account/delete')}
        />
      </Card>

      {/* Secondary on purpose: the screen has no blue primary, and a red fill would
          make leaving the loudest thing here (docs/DESIGN_PREMIUM.md ق١). */}
      <Button label={t('common.signOut')} variant="outline" icon="log-out-outline" onPress={() => void confirmSignOut()} fullWidth />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  ltr: { writingDirection: 'ltr', textAlign: 'auto' },
});
