/** Account tab header: avatar, name, sign-in phone, and for a technician or a company what it is and where its verification stands. */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar, Badge, Card, Icon, Text, formatPhone, useI18n, useTheme, type User } from '@montra/core';
import type { ProStatus } from './useProStatus';

export function ProfileHeader({ user, pro }: { user: User; pro: ProStatus }) {
  const theme = useTheme();
  const { t } = useI18n();
  const phone = user.loginPhone ?? user.phone;
  const name = user.name || t('account.addName');
  return (
    <Card onPress={() => router.push('/settings/profile')} accessibilityLabel={`${name}. ${t('account.editProfile')}`}>
      <View style={styles.row}>
        <Avatar name={user.name} size={56} />
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={1}>
            {name}
          </Text>
          {phone ? <Text variant="caption">{formatPhone(phone)}</Text> : null}
          {pro.role && pro.state !== 'verified' ? (
            pro.ready ? (
              <Badge label={t(`account.roleBadge.${pro.role}.${pro.state}`)} tone={pro.state === 'pending' ? 'warning' : pro.state === 'rejected' ? 'danger' : 'neutral'} />
            ) : null
          ) : user.proType ? (
            <Badge
              label={user.proCompanyName ? `${t(`market.verification.verified${user.proType}`)} · ${user.proCompanyName}` : t(`market.verification.verified${user.proType}`)}
              tone="success"
              icon="checkmark-circle"
            />
          ) : null}
        </View>
        <Icon name="create-outline" size={20} color={theme.colors.textMuted} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 4 },
});
