/**
 * OWNER: agent "business-factory-shared" — Profile, language, sign-in phone, sign out.
 *
 * Only the display name is editable here: an email change revokes every session
 * and its replacement token is sent as a cookie the app never sees (see
 * authApi.updateProfile), so email changes stay on the trader portal.
 * Switching between Arabic and English flips the layout direction, which
 * restarts the app (handled by core's setLocale).
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  apiErrorMessage,
  authApi,
  Button,
  Card,
  Chip,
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

export default function AccountSettingsScreen() {
  const { t, locale, locales, setLocale } = useI18n();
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
          disabled={!name.trim() || name.trim() === user?.name}
          onPress={saveName}
        />
        {profile?.companyName ? <InfoRow label={t('shared.settings.company')} value={profile.companyName} /> : null}
        {user?.email ? (
          <View>
            <InfoRow label={t('shared.settings.email')} value={user.email} ltr />
            <Text variant="small">{t('shared.settings.emailHint')}</Text>
          </View>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('shared.settings.loginPhone')} />
        <Text variant="bodyStrong" style={styles.ltr}>
          {user?.loginPhone ? formatPhone(user.loginPhone) : t('shared.settings.noLoginPhone')}
        </Text>
        <Button
          label={user?.loginPhone ? t('shared.settings.changePhone') : t('shared.settings.linkPhone')}
          variant="outline"
          icon="logo-whatsapp"
          onPress={() => router.push('/account/link-phone')}
        />
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('shared.settings.language')} />
        <Text variant="caption">{t('shared.settings.languageHint')}</Text>
        <View style={styles.chips}>
          {locales.map((l) => (
            <Chip
              key={l.code}
              label={l.name}
              selected={l.code === locale}
              onPress={() => {
                if (l.code !== locale) void setLocale(l.code);
              }}
            />
          ))}
        </View>
      </Card>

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

      <Button label={t('common.signOut')} variant="destructive" icon="log-out-outline" onPress={() => void confirmSignOut()} fullWidth />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ltr: { writingDirection: 'ltr', textAlign: 'auto' },
});
