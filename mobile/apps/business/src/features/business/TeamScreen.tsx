/**
 * Business account «الفريق»: the owner invites people by mobile number
 * (SALES | ACCOUNTS), switches their role and removes them. The server
 * enforces owner-only on every call (403 otherwise); a delegated member who
 * opens this screen sees the list but the actions fail with that 403.
 * The «الفريق» tab of both modes, shown to the owner only (src/lib/teamRole.ts),
 * ending with «سجل نشاط الفريق» (TeamActivity.tsx).
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Avatar,
  Badge,
  Button,
  Divider,
  Input,
  ScreenState,
  Screen,
  SegmentedTabs,
  Text,
  apiErrorMessage,
  businessApi,
  normalizeDigits,
  toast,
  useApi,
  useI18n,
  usePagedList,
  type BadgeTone,
  type TFunction,
} from '@montra/core';
import { confirmAction } from '../shared/confirm';
import { Surface } from './dense/Surface';
import { TeamActivity } from './TeamActivity';
import { space } from './dense/tokens';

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
  // «سجل نشاط الفريق»: what members did as the business (owner only).
  const activity = usePagedList((page, signal) => businessApi.teamActivity({ page, limit: 20 }, signal), []);
  const refreshAll = async () => {
    await Promise.all([team.refresh(), activity.refresh()]);
  };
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

  const members = (team.data ?? []).filter((m) => m.status !== 'REMOVED');
  const others = members.filter((m) => m.role !== 'OWNER');

  return (
    <Screen scroll refreshing={team.refreshing || activity.refreshing} onRefresh={refreshAll}>
      <Text variant="caption" tone="muted">
        {t('business.team.intro')}
      </Text>

      <Text variant="subheading" accessibilityRole="header" style={styles.title}>
        {t('business.team.members')}
      </Text>
      <ScreenState
        loading={team.loading && !team.data}
        error={team.data ? null : team.error}
        onRetry={team.reload}
        rows={2}
        noPermission={{ message: t('business.team.ownerOnly') }}
      >
        <Surface padded={false}>
          {members.map((m, i) => (
            <View key={m.id}>
              {i > 0 ? <Divider /> : null}
              <View style={styles.member}>
                <View style={styles.head}>
                  <Avatar name={m.name ?? m.phone ?? '?'} size={40} />
                  <View style={styles.flex}>
                    <Text variant="label" numberOfLines={1}>
                      {m.name ?? t('business.team.unnamed')}
                    </Text>
                    {m.phone ? (
                      <Text variant="small" tone="muted" tabular style={styles.ltr}>
                        {m.phone}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.badges}>
                    <Badge label={t(`business.team.roles.${m.role}`)} tone={m.role === 'OWNER' ? 'verified' : 'neutral'} />
                    {m.status !== 'ACTIVE' ? <Badge label={t(`business.team.statuses.${m.status}`)} tone={STATUS_TONE[m.status]} /> : null}
                  </View>
                </View>
                {m.role !== 'OWNER' ? (
                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => void switchRole(m)}
                      accessibilityRole="button"
                      accessibilityLabel={m.role === 'SALES' ? t('business.team.makeAccounts') : t('business.team.makeSales')}
                      style={styles.textAction}
                    >
                      <Text variant="label" tone="link">
                        {m.role === 'SALES' ? t('business.team.makeAccounts') : t('business.team.makeSales')}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => void remove(m)} accessibilityRole="button" accessibilityLabel={t('business.team.remove')} style={styles.textAction}>
                      <Text variant="label" tone="danger">
                        {t('business.team.remove')}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
          {others.length === 0 ? (
            <View style={styles.member}>
              <Text variant="caption" tone="muted">
                {t('business.team.emptyHint')}
              </Text>
            </View>
          ) : null}
        </Surface>
      </ScreenState>

      <Surface style={styles.invite}>
        <Text variant="subheading" accessibilityRole="header" style={styles.title}>
          {t('business.team.inviteTitle')}
        </Text>
        <Text variant="caption" tone="muted">
          {t('business.team.inviteHint')}
        </Text>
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
        <Text variant="small" tone="muted">
          {t(`business.team.roleHints.${role}`)}
        </Text>
        <Button label={t('business.team.invite')} icon="person-add-outline" variant="electric" size="lg" fullWidth onPress={invite} loading={busy} disabled={!phone.trim()} />
      </Surface>

      <TeamActivity list={activity} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontWeight: '600' },
  member: { padding: space.s16, gap: space.s8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s12 },
  flex: { flex: 1, minWidth: 0 },
  badges: { gap: space.s4, alignItems: 'flex-end' },
  actions: { flexDirection: 'row', gap: space.s16, paddingStart: 52 },
  textAction: { minHeight: 44, justifyContent: 'center' },
  invite: { gap: space.s12 },
  ltr: { writingDirection: 'ltr', alignSelf: 'flex-start' },
});
