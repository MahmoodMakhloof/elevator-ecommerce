/**
 * Managed-market chat (docs/OPEN_MARKET.md «وضع السوق» + «المحادثة»): pure rules, spec `market-chat.spec.ts`.
 *
 * One thread per (request, trader). Only its two parties may read or write; an admin may read (for
 * disputes) and never write. The customer reaches the trader as «تاجر #N», the trader reaches the
 * customer as «العميل». Every message is masked (phones, links, e-mails, handles, spelled-out numbers)
 * before it is stored; the original is kept only for the admin.
 */
import { signedMediaUrl } from '../open-market/market-files';
import { scanManagedText } from '../open-market/managed-market';
import type { ContactKind } from '../open-market/contact-mask';

export const CHAT_MAX_TEXT = 2000;
export const CHAT_MAX_ATTACHMENTS = 3;
export const CHAT_PAGE_DEFAULT = 30;
export const CHAT_PAGE_MAX = 100;
export const CHAT_PREVIEW_LEN = 120;
/** A push + in-app notice for a thread at most this often while the other side has unread messages. */
export const CHAT_NOTIFY_GAP_MS = 5 * 60_000;
/** The mask-attempt list looks at this many days. */
export const MASK_FLAG_WINDOW_DAYS = 30;

export type ThreadSide = 'CUSTOMER' | 'TRADER' | 'ADMIN';

export interface ThreadParties {
  customerId: string;
  traderUserId: string;
}

/** Which side of the thread a signed-in user is, or null (a stranger: the caller answers 404, never 403). */
export function threadSide(thread: ThreadParties, user: { id: string; role?: string | null }): ThreadSide | null {
  if (user.id === thread.customerId) return 'CUSTOMER';
  if (user.id === thread.traderUserId) return 'TRADER';
  if (user.role === 'ADMIN') return 'ADMIN';
  return null;
}

export type SendRefusal = 'ADMIN_READ_ONLY' | 'EMPTY' | 'TOO_LONG' | 'TOO_MANY_ATTACHMENTS' | 'CHAT_OFF' | 'NOT_MANAGED' | 'REQUEST_CLOSED';

/** Whether `side` may send this draft into a thread of a request in `mode` / `status`. */
export function sendRefusal(i: {
  side: ThreadSide;
  text: string;
  attachments: number;
  chatEnabled: boolean;
  requestMode: string;
  requestStatus: string;
}): SendRefusal | null {
  if (i.side === 'ADMIN') return 'ADMIN_READ_ONLY';
  if (i.requestMode !== 'MANAGED') return 'NOT_MANAGED';
  if (!i.chatEnabled) return 'CHAT_OFF';
  if (i.requestStatus === 'CANCELLED' || i.requestStatus === 'DRAFT') return 'REQUEST_CLOSED';
  if (!i.text.trim() && !i.attachments) return 'EMPTY';
  if (i.text.length > CHAT_MAX_TEXT) return 'TOO_LONG';
  if (i.attachments > CHAT_MAX_ATTACHMENTS) return 'TOO_MANY_ATTACHMENTS';
  return null;
}

/** More than `perMinute` messages in the last minute. */
export function overRate(sentInLastMinute: number, perMinute: number): boolean {
  return sentInLastMinute >= perMinute;
}

/** Zero-width / bidi control characters people use to hide digits from a filter; removed before scanning. */
const INVISIBLE = /[​-‏‪-‮⁠﻿]/g;

export interface PreparedText {
  body: string;
  rawBody: string | null;
  masked: boolean;
  kinds: ContactKind[];
}

/** The text as stored: invisible characters removed, contact details masked (the original kept when it changed). */
export function prepareText(raw: string): PreparedText {
  const clean = (raw ?? '').replace(INVISIBLE, '').trim();
  const scan = scanManagedText(clean);
  const body = scan.text ?? '';
  return { body, rawBody: scan.masked ? clean : null, masked: scan.masked, kinds: scan.kinds };
}

/** Notify the other side now? First unread message, or the last notice is old enough. */
export function shouldNotify(recipientUnreadBefore: number, lastMessageAt: Date | null, now: Date): boolean {
  return recipientUnreadBefore === 0 || !lastMessageAt || now.getTime() - lastMessageAt.getTime() >= CHAT_NOTIFY_GAP_MS;
}

export function previewOf(body: string, hasImage: boolean, imageLabel: string): string {
  const text = body.replace(/\s+/g, ' ').trim();
  if (!text) return hasImage ? imageLabel : '';
  return text.length > CHAT_PREVIEW_LEN ? `${text.slice(0, CHAT_PREVIEW_LEN - 1)}…` : text;
}

export interface StoredMessage {
  id: string;
  threadId: string;
  senderRole: string;
  senderUserId: string | null;
  kind: string;
  body: string;
  rawBody: string | null;
  attachments: unknown;
  masked: boolean;
  /** INVOICE messages: the invoice the card is drawn from. */
  refId?: string | null;
  createdAt: Date;
}

function imagesOf(v: unknown): Array<{ url: string; mime: string; size: number }> {
  if (!Array.isArray(v)) return [];
  return v
    .filter((a): a is { url: string; mime?: string; size?: number } => !!a && typeof (a as { url?: unknown }).url === 'string')
    .map((a) => ({ url: signedMediaUrl(a.url), mime: a.mime ?? 'image/jpeg', size: Number(a.size ?? 0) }));
}

/**
 * A message as a PARTY reads it (also what the socket pushes): the masked body only; no user ids, no
 * original text. Images are short-lived signed links; the uploader's file name is never sent.
 */
export function messageView(m: StoredMessage) {
  return {
    id: m.id,
    threadId: m.threadId,
    senderRole: m.senderRole,
    kind: m.kind,
    body: m.body,
    attachments: imagesOf(m.attachments),
    masked: m.masked,
    invoiceId: m.kind === 'INVOICE' ? m.refId ?? null : null,
    createdAt: m.createdAt,
  };
}

/** The admin's read of a message: also who sent it and what was typed before masking. */
export function adminMessageView(m: StoredMessage) {
  return { ...messageView(m), senderUserId: m.senderUserId, rawBody: m.rawBody };
}

/** Users whose masked attempts reached the threshold (rows are per-user attempt counts). */
export function flaggedUsers<T extends { count: number }>(rows: T[], threshold: number): T[] {
  return rows.filter((r) => r.count >= threshold).sort((a, b) => b.count - a.count);
}

/** The cookie header → name/value pairs (the socket handshake has no cookie-parser). */
export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    let v = part.slice(i + 1).trim();
    if (!k) continue;
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export const threadRoom = (threadId: string) => `thread:${threadId}`;
export const userRoom = (userId: string) => `user:${userId}`;

/** What the gateway pushes (server → clients). */
export type ChatEvent =
  | { type: 'message'; threadId: string; message: ReturnType<typeof messageView>; customerId: string; traderUserId: string; unread: { customer: number; trader: number } }
  | { type: 'read'; threadId: string; side: ThreadSide; customerId: string; traderUserId: string }
  /** An invoice of the thread changed state: clients re-read the card (never carries money figures). */
  | { type: 'invoice'; threadId: string; invoiceId: string; status: string; customerId: string; traderUserId: string }
  /** An instant technician job changed: the two parties refetch it over REST (never carries job data). */
  | { type: 'job'; jobId: string; version: number; userIds: string[] };
