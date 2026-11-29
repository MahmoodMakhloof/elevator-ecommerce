/**
 * A refused permission must never be a dead end: the OS will not ask again,
 * so explain why we need it and offer the system settings.
 */

import { Alert, Linking } from 'react-native';
import { getT } from '@montra/core';

export type PermissionKind = 'camera' | 'gallery' | 'mic';

const MESSAGE_KEYS: Record<PermissionKind, string> = {
  camera: 'common.media.permissionCamera',
  gallery: 'common.media.permissionGallery',
  mic: 'common.media.permissionMic',
};

export function explainDenied(kind: PermissionKind): void {
  const t = getT();
  Alert.alert(t('market.permission.title'), t(MESSAGE_KEYS[kind]), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('market.permission.openSettings'), onPress: () => void Linking.openSettings().catch(() => undefined) },
  ]);
}
