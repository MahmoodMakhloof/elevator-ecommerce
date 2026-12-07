/**
 * Background upload of draft photos. Each photo is compressed on the device
 * and uploaded as soon as it is added, so by the time the customer has typed
 * the title most photos are already on the server and "send" is instant.
 *
 * Uploads need a session (the endpoint is authenticated), so for guests the
 * photos wait locally and start uploading the moment they sign in.
 * fetch has no upload progress events, so progress is per photo:
 * waiting → uploading → done | failed (tap to retry).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadCompressedRequestPhoto } from '@montra/core';
import type { DraftPhoto } from './draft';

export type PhotoStatus = 'waiting' | 'uploading' | 'done' | 'failed';

/** Two at a time: faster than one on 4G, gentle on weak 3G links. */
const CONCURRENCY = 2;

/** Works for any draft holding `photos` (the request draft, the batch quote draft). */
export function usePhotoUploads<P extends DraftPhoto, D extends { photos: P[] }>(
  photos: P[],
  update: (fn: (d: D) => Partial<D>) => void,
  enabled: boolean,
) {
  const [status, setStatus] = useState<Record<string, PhotoStatus>>({});
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled) return;
    const candidates = photos.filter(
      (p) => !p.url && !inFlight.current.has(p.key) && status[p.key] !== 'failed',
    );
    const room = CONCURRENCY - inFlight.current.size;
    for (const photo of candidates.slice(0, Math.max(0, room))) {
      inFlight.current.add(photo.key);
      setStatus((s) => ({ ...s, [photo.key]: 'uploading' }));
      uploadCompressedRequestPhoto({ uri: photo.localUri, width: photo.width, height: photo.height })
        .then(
          (url) => {
            // Free the slot before the state change so the next effect run can start another upload.
            inFlight.current.delete(photo.key);
            // The photo may have been removed meanwhile: map() only patches it if still there.
            update((d) => ({ photos: d.photos.map((p) => (p.key === photo.key ? { ...p, url } : p)) }) as Partial<D>);
            setStatus((s) => ({ ...s, [photo.key]: 'done' }));
          },
          () => {
            inFlight.current.delete(photo.key);
            setStatus((s) => ({ ...s, [photo.key]: 'failed' }));
          },
        );
    }
  }, [photos, status, enabled, update]);

  const retry = useCallback((key: string) => {
    setStatus((s) => ({ ...s, [key]: 'waiting' }));
  }, []);

  const statusOf = useCallback(
    (p: DraftPhoto): PhotoStatus => (p.url ? 'done' : status[p.key] ?? 'waiting'),
    [status],
  );

  const pending = photos.filter((p) => !p.url && status[p.key] !== 'failed').length;
  const failed = photos.filter((p) => !p.url && status[p.key] === 'failed').length;

  return { statusOf, retry, pending, failed };
}
