/**
 * Raw uploads (multipart field "file") → `{ url }`. Usually call the
 * higher-level helpers in media.ts, which compress first.
 * Backend: backend/src/upload/upload.controller.ts
 */

import { upload, type UploadFile } from './http';

export type { UploadFile };

/** JPEG / PNG / WebP product or request photo. */
export function uploadImage(file: UploadFile): Promise<{ url: string }> {
  return upload('/upload/image', file);
}

/** WebM, Ogg, M4A or MP3 voice note for a part request. */
export function uploadVoiceNote(file: UploadFile): Promise<{ url: string }> {
  return upload('/upload/voice-note', file);
}

/** Private document photo (ID, commercial register…); only the owner and admins can open it. */
export function uploadVerificationDoc(file: UploadFile): Promise<{ url: string }> {
  return upload('/upload/verification-doc', file);
}
