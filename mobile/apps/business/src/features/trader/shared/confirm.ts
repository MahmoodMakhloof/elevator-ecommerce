import { Alert } from 'react-native';
import { getT } from '@montra/core';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  destructive?: boolean;
}

/**
 * Native confirm dialog as a promise. The system dialog is familiar, reads
 * well with TalkBack/VoiceOver and costs nothing in bundle size.
 */
export function confirmAction({ title, message, confirmLabel, destructive }: ConfirmOptions): Promise<boolean> {
  const t = getT();
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
