/**
 * Any-format file attachments from the phone (PDF, Excel, Word, DWG, ZIP, images…),
 * through expo-document-picker. Used by tenders; the open-market request/offer
 * screens can reuse it as well.
 *
 * The server checks type and size again (never trust the picker's MIME type).
 */
import * as DocumentPicker from 'expo-document-picker';
import { upload, type RequestOptions } from '../api/http';

export interface PickedDocument {
  uri: string;
  name: string;
  /** Bytes; 0 when the platform did not report it. */
  size: number;
  mime: string;
}

export interface PickDocumentsOptions {
  multiple?: boolean;
  /** Files above this are dropped and listed in `tooLarge`. Default 15 MB. */
  maxSizeMb?: number;
  /** MIME types or wildcards for the system picker; default any file. */
  types?: string[];
}

export interface PickDocumentsResult {
  files: PickedDocument[];
  /** Names of files over the size limit (to tell the user). */
  tooLarge: string[];
}

const EXT_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  dwg: 'image/vnd.dwg',
  dxf: 'image/vnd.dxf',
  zip: 'application/zip',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** A usable MIME type: the picker's, else guessed from the extension. */
export function guessMime(name: string, reported?: string | null): string {
  if (reported && reported !== 'application/octet-stream') return reported;
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  return EXT_MIME[ext] ?? 'application/octet-stream';
}

/** Opens the system file picker. Cancelling returns no files. */
export async function pickDocuments(opts: PickDocumentsOptions = {}): Promise<PickDocumentsResult> {
  const max = (opts.maxSizeMb ?? 15) * 1024 * 1024;
  const res = await DocumentPicker.getDocumentAsync({
    type: opts.types?.length ? opts.types : '*/*',
    multiple: opts.multiple ?? false,
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.length) return { files: [], tooLarge: [] };
  const files: PickedDocument[] = [];
  const tooLarge: string[] = [];
  for (const a of res.assets) {
    const name = a.name || 'file';
    const size = typeof a.size === 'number' ? a.size : 0;
    if (size > max) {
      tooLarge.push(name);
      continue;
    }
    files.push({ uri: a.uri, name, size, mime: guessMime(name, a.mimeType) });
  }
  return { files, tooLarge };
}

/** Multipart upload of one picked document (field "file") to an API path, e.g. "/tender-files". */
export function uploadDocument<T = { url: string }>(
  path: string,
  doc: PickedDocument,
  fields: Record<string, string> = {},
  opts: Omit<RequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return upload<T>(path, { uri: doc.uri, name: doc.name, type: doc.mime }, fields, opts);
}
