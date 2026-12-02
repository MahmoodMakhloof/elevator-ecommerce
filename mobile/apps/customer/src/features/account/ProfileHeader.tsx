/** Account tab header: avatar, name, sign-in phone and the verified badge. */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar, Badge, Card, Icon, Text, formatPhone, useI18n, useTheme, type User } from '@montra/core';

export function ProfileHeader({ user }: { user: User }) {
  const theme = useTheme();
  const { t } = useI18n();
  const phone = user.loginPhone ?? user.phone;
  return (
    <Card onPress={() => router.push('/settings/profile')} accessibilityLabel={`${user.name}. ${t('account.editProfile')}`}>
      <View style={styles.row}>
        <Avatar name={user.name} size={56} />
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={1}>
            {user.name}
          </Text>
          {phone ? <Text variant="caption">{formatPhone(phone)}</Text> : null}
          {user.proType ? (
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
