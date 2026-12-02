/**
 * Photos attached to a service request: picked from camera/gallery, shown at
 * once, compressed and uploaded in the background (POST /upload/image).
 * Failed uploads are dropped with a toast so the form never submits a local URI.
 */
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { pickImages, takePhoto, toast, uploadCompressedImage, useI18n, type PickedImage, type PickResult } from '@montra/core';

interface Photo {
  key: string;
  uri: string;
  url: string | null;
}

export function usePhotoUploads(max: number) {
  const { t } = useI18n();
  const [photos, setPhotos] = useState<Photo[]>([]);

  const uploadOne = useCallback(
    async (picked: PickedImage) => {
      const key = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setPhotos((p) => [...p, { key, uri: picked.uri, url: null }]);
      try {
        const url = await uploadCompressedImage(picked);
        setPhotos((p) => p.map((x) => (x.key === key ? { ...x, url } : x)));
      } catch {
        setPhotos((p) => p.filter((x) => x.key !== key));
        toast.error(t('common.media.uploadFailed'));
      }
    },
    [t],
  );

  const handle = useCallback(
    (res: PickResult) => {
      if (res.status === 'denied') toast.error(t('common.media.permissionCamera'));
      if (res.status === 'picked') res.images.forEach((img) => void uploadOne(img));
    },
    [t, uploadOne],
  );

  const add = useCallback(() => {
    const room = max - photos.length;
    if (room <= 0) {
      toast.info(t('common.media.maxImages', { max }));
      return;
    }
    Alert.alert(t('common.media.addPhoto'), undefined, [
      { text: t('common.media.takePhoto'), onPress: () => void takePhoto().then(handle) },
      { text: t('common.media.pickFromGallery'), onPress: () => void pickImages(room).then(handle) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }, [max, photos.length, handle, t]);

  const remove = useCallback((index: number) => setPhotos((p) => p.filter((_, i) => i !== index)), []);

  return {
    uris: photos.map((p) => p.uri),
    busyIndexes: photos.map((p, i) => (p.url ? -1 : i)).filter((i) => i >= 0),
    urls: photos.map((p) => p.url).filter((u): u is string => !!u),
    uploading: photos.some((p) => !p.url),
    add,
    remove,
  };
}
