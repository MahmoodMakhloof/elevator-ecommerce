/** Managed-market chat REST (backend/src/market-chat). The same service the socket uses: this is the fallback and the history. */
import { request } from '../api/http';

export type ChatSide = 'CUSTOMER' | 'TRADER' | 'ADMIN';

export interface ChatMessage {
  id: string;
  threadId: string;
  senderRole: 'CUSTOMER' | 'TRADER' | 'SYSTEM';
  kind: 'TEXT' | 'IMAGE' | 'SYSTEM';
  body: string;
  attachments: Array<{ url: string }>;
  masked: boolean;
  createdAt: string;
}

export interface ChatThreadMeta {
  id: string;
  requestId: string;
  side: ChatSide;
  requestTitle: string;
  requestReference: string;
  requestStatus: string;
  /** «تاجر #N» for the customer, «العميل» for the trader. */
  counterpart: string;
  chatOpen: boolean;
  unread: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
}

export interface ChatThreadRow {
  id: string;
  requestId: string;
  side: ChatSide;
  requestTitle: string;
  requestReference: string;
  requestStatus: string;
  counterpart: string;
  unread: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
}

export interface ChatHistory {
  items: ChatMessage[];
  hasMore: boolean;
  nextBefore: string | null;
}

export interface ChatSendResult {
  message: ChatMessage;
  masked: boolean;
  notice: ChatMessage | null;
}

const enc = encodeURIComponent;

export function chatThreads(side?: 'customer' | 'trader'): Promise<{ items: ChatThreadRow[]; total: number }> {
  return request('/market/chat/threads', { query: { side, limit: 50 } });
}

export function chatUnread(): Promise<{ customer: number; trader: number }> {
  return request('/market/chat/unread');
}

export function chatOpenThread(offerId: string): Promise<ChatThreadMeta> {
  return request(`/market/chat/offers/${enc(offerId)}/thread`, { method: 'POST' });
}

export function chatThread(id: string): Promise<ChatThreadMeta> {
  return request(`/market/chat/threads/${enc(id)}`);
}

export function chatHistory(id: string, before?: string | null): Promise<ChatHistory> {
  return request(`/market/chat/threads/${enc(id)}/messages`, { query: { before: before ?? undefined } });
}

export function chatSend(id: string, input: { text?: string; attachments?: string[] }): Promise<ChatSendResult> {
  return request(`/market/chat/threads/${enc(id)}/messages`, { method: 'POST', body: input });
}

export function chatRead(id: string): Promise<{ unread: number }> {
  return request(`/market/chat/threads/${enc(id)}/read`, { method: 'POST' });
}
