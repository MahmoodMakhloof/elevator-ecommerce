/**
 * OWNER: agent "business-factory-shared".
 * Camera-or-gallery chooser for support attachments. Returns the picked
 * image (compression and upload happen in the caller) or null when cancelled.
 * A denied permission explains why and offers the system settings.
 */

import { Alert, Linking } from 'react-native';
import { getT, pickImages, takePhoto, type PickedImage, type PickResult } from '@montra/core';

function handle(result: PickResult, deniedKey: string): PickedImage | null {
  if (result.status === 'picked') return result.images[0] ?? null;
  if (result.status === 'denied') {
    const t = getT();
    Alert.alert(t(deniedKey), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.media.openSettings'), onPress: () => void Linking.openSettings() },
    ]);
  }
  return null;
}

export function pickPhoto(title: string): Promise<PickedImage | null> {
  const t = getT();
  return new Promise((resolve) => {
    Alert.alert(
      title,
      undefined,
      [
        { text: t('common.media.takePhoto'), onPress: () => void takePhoto().then((r) => resolve(handle(r, 'common.media.permissionCamera'))) },
        { text: t('common.media.pickFromGallery'), onPress: () => void pickImages(1).then((r) => resolve(handle(r, 'common.media.permissionGallery'))) },
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}
