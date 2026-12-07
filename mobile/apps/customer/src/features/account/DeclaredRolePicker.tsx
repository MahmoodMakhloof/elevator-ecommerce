/**
 * «ما الذي يصفك؟» (v10 buyer #9): what the person says they are — «فني» /
 * «شركة مصاعد» / «مالك عقار / مدير مبنى». Optional and unverified (User.declaredRole,
 * informational): tapping the picked one again clears it. Verification
 * (proType) is still what grants PRO prices or provider tools.
 */

import { StyleSheet, View } from 'react-native';
import { Chip, DECLARED_ROLES, Text, useI18n, type DeclaredRole } from '@montra/core';

export function DeclaredRolePicker({ value, onChange }: { value: DeclaredRole | null; onChange: (v: DeclaredRole | null) => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.box}>
      <Text variant="label" nativeID="declaredRole">
        {t('buyer.role.label')}
      </Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabelledBy="declaredRole">
        {DECLARED_ROLES.map((r) => (
          <Chip key={r} label={t(`buyer.role.${r}`)} selected={value === r} onPress={() => onChange(value === r ? null : r)} />
        ))}
      </View>
      <Text variant="caption" tone="muted">
        {t('buyer.role.hint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
