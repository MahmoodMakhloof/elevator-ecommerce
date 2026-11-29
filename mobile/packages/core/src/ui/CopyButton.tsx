/**
 * Copy-to-clipboard (expo-clipboard) with a toast, for values people paste
 * into another app: bank account numbers, IBANs, InstaPay handles, link codes.
 */

import * as Clipboard from 'expo-clipboard';
import { Pressable, StyleSheet } from 'react-native';
import { getT, useI18n } from '../i18n';
import { Icon } from './Icon';
import { useTheme } from './theme';
import { toast } from './Toast';

/** Copies `value` and confirms with a toast. Resolves false when the clipboard is unavailable. */
export async function copyToClipboard(value: string): Promise<boolean> {
  const t = getT();
  try {
    await Clipboard.setStringAsync(value);
    toast.success(t('common.copied'));
    return true;
  } catch {
    toast.error(t('common.copyFailed'));
    return false;
  }
}

export interface CopyButtonProps {
  value: string;
  /** What is copied, for screen readers ("Copy IBAN"). */
  label: string;
  size?: number;
}

/** 48 dp icon button placed next to a value. */
export function CopyButton({ value, label, size = 20 }: CopyButtonProps) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => void copyToClipboard(value)}
      accessibilityRole="button"
      accessibilityLabel={t('common.copyLabel', { label })}
      hitSlop={4}
      style={({ pressed }) => [styles.btn, { borderRadius: theme.radius.md, backgroundColor: pressed ? theme.colors.muted : 'transparent' }]}
    >
      <Icon name="copy-outline" size={size} color={theme.colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
