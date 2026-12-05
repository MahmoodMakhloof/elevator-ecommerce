/**
 * Business account «الفريق»: the owner invites people by mobile number
 * (SALES | ACCOUNTS), switches their role and removes them. The server
 * enforces owner-only on every call (403 otherwise); a delegated member who
 * opens this screen sees the list but the actions fail with that 403.
 * Reached from More (both modes).
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  Loading,
  Screen,
  SegmentedTabs,
  Text,
  apiErrorMessage,
  businessApi,
  normalizeDigits,
  toast,
  useApi,
  useI18n,
  type BadgeTone,
  type TFunction,
} from '@montra/core';
import { confirmAction } from '../src/features/shared/confirm';

const STATUS_TONE: Record<businessApi.MemberStatus, BadgeTone> = { ACTIVE: 'success', INVITED: 'warning', REMOVED: 'neutral' };

/** The API answers in English; show the matching translated sentence. */
function teamError(err: unknown, t: TFunction): string {
  const m = apiErrorMessage(err, '');
  if (/already on the team/i.test(m)) return t('business.team.errors.alreadyMember');
  if (/account owner/i.test(m)) return t('business.team.errors.ownerNumber');
  if (/invalid mobile/i.test(m)) return t('business.team.errors.invalidPhone');
  if (/at most/i.test(m)) return t('business.team.errors.full');
  return t('business.team.errors.generic');
}

export default function TeamScreen() {
  const { t } = useI18n();
  const team = useApi((signal) => businessApi.team(undefined, signal), []);
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<businessApi.TeamRole>('SALES');
  const [busy, setBusy] = useState(false);

  const invite = async () => {
    const value = normalizeDigits(phone).trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      await businessApi.invite({ phone: value, role });
      toast.success(t('business.team.invited'));
      setPhone('');
      await team.reload();
    } catch (err) {
      toast.error(teamError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const switchRole = async (m: businessApi.BusinessMember) => {
    const next: businessApi.TeamRole = m.role === 'SALES' ? 'ACCOUNTS' : 'SALES';
    try {
      await businessApi.changeRole(m.id, next);
      toast.success(t('business.team.roleChanged'));
      await team.reload();
    } catch (err) {
      toast.error(teamError(err, t));
    }
  };

  const remove = async (m: businessApi.BusinessMember) => {
    const ok = await confirmAction({
      title: t('business.team.removeTitle'),
      message: t('business.team.removeMessage'),
      confirmLabel: t('business.team.remove'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await businessApi.removeMember(m.id);
      toast.success(t('business.team.removed'));
      await team.reload();
    } catch (err) {
      toast.error(teamError(err, t));
    }
  };

  return (
    <Screen scroll refreshing={team.refreshing} onRefresh={team.refresh}>
      <Stack.Screen options={{ title: t('business.team.title') }} />
      <Text variant="caption" tone="muted">{t('business.team.intro')}</Text>

      <Card>
        <Text variant="heading">{t('business.team.inviteTitle')}</Text>
        <Text variant="caption" tone="muted">{t('business.team.inviteHint')}</Text>
        <Input
          label={t('business.team.phone')}
          placeholder={t('business.team.phonePlaceholder')}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="off"
          ltr
        />
        <Text variant="label">{t('business.team.role')}</Text>
        <SegmentedTabs<businessApi.TeamRole>
          options={[
            { key: 'SALES', label: t('business.team.roles.SALES') },
            { key: 'ACCOUNTS', label: t('business.team.roles.ACCOUNTS') },
          ]}
          value={role}
          onChange={setRole}
        />
        <Text variant="caption" tone="muted">{t(`business.team.roleHints.${role}`)}</Text>
        <Button label={t('business.team.invite')} icon="person-add-outline" onPress={invite} loading={busy} disabled={!phone.trim()} />
      </Card>

      <Text variant="heading">{t('business.team.members')}</Text>
      {team.loading && !team.data ? (
        <Loading />
      ) : team.error && !team.data ? (
        <ErrorState error={team.error} onRetry={team.reload} />
      ) : (
        (team.data ?? []).map((m) => (
          <Card key={m.id}>
            <View style={styles.head}>
              <View style={styles.flex}>
                <Text variant="bodyStrong">{m.name ?? t('business.team.unnamed')}</Text>
                {m.phone ? <Text variant="caption" tone="muted" style={styles.ltr}>{m.phone}</Text> : null}
              </View>
              <View style={styles.badges}>
                <Badge label={t(`business.team.roles.${m.role}`)} tone={m.role === 'OWNER' ? 'primary' : 'neutral'} />
                <Badge label={t(`business.team.statuses.${m.status}`)} tone={STATUS_TONE[m.status]} />
              </View>
            </View>
            {m.role !== 'OWNER' ? (
              <View style={styles.actions}>
                <Button
                  size="sm"
                  variant="outline"
                  label={m.role === 'SALES' ? t('business.team.makeAccounts') : t('business.team.makeSales')}
                  onPress={() => void switchRole(m)}
                />
                <Button size="sm" variant="destructive" label={t('business.team.remove')} onPress={() => void remove(m)} />
              </View>
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  badges: { gap: 6, alignItems: 'flex-end' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  ltr: { writingDirection: 'ltr', textAlign: 'left' },
});
