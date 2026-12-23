/**
 * The bottom bar of the cart and the checkout: what is paid, always in sight, beside the one
 * button that moves on.
 */

import { StyleSheet, View } from 'react-native';
import { Button, Price, storeApi, Text, type IconName } from '@montra/core';

export interface PayBarProps {
  label: string;
  amount: number;
  action: string;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}

export function PayBar({ label, amount, action, icon, disabled, loading, onPress }: PayBarProps) {
  return (
    <View style={styles.bar}>
      <View style={styles.amount}>
        <Text variant="small" tone="muted" numberOfLines={1}>
          {label}
        </Text>
        <Price amount={amount} currency={storeApi.STORE_CURRENCY} variant="heading" numberOfLines={1} currencyStyle={styles.currency} />
      </View>
      <Button label={action} variant="electric" size="lg" icon={icon} disabled={disabled} loading={loading} onPress={onPress} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  amount: { flexShrink: 1 },
  currency: { fontSize: 12 },
  button: { flex: 1 },
});
