/**
 * OWNER: agent "business-factory-shared".
 * Native confirm dialog as a promise, so screens can write
 * `if (!(await confirmAction(...))) return;` before a destructive or
 * irreversible call (sign out, unlink, status changes).
 */

import { Alert } from 'react-native';
import { getT } from '@montra/core';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  destructive?: boolean;
  /** Defaults to common.cancel. */
  cancelLabel?: string;
}

export function confirmAction({ title, message, confirmLabel, destructive, cancelLabel }: ConfirmOptions): Promise<boolean> {
  const t = getT();
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel ?? t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      // Android: tapping outside dismisses without calling a button.
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
