/** Managed-market chat REST (backend/src/market-chat). The same service the socket uses: this is the fallback and the history. */
import { request } from '../api/http';

export type ChatSide = 'CUSTOMER' | 'TRADER' | 'ADMIN';

export interface ChatMessage {
  id: string;
  threadId: string;
  senderRole: 'CUSTOMER' | 'TRADER' | 'SYSTEM';
  kind: 'TEXT' | 'IMAGE' | 'SYSTEM' | 'INVOICE';
  /** For kind INVOICE: the invoice this message announces. */
  invoiceId?: string | null;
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

// ------------------------------------------------------------------ invoices (managed-market payments)

export type InvoiceStatus =
  | 'OPEN' | 'SUPERSEDED' | 'EXPIRED' | 'WITHDRAWN' | 'AWAITING_CONFIRMATION' | 'PAID' | 'SHIPPED'
  | 'RECEIVED' | 'DISPUTED' | 'RELEASED' | 'REFUNDED' | 'SPLIT';

export interface InvoiceLine {
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
}

interface InvoiceBase {
  id: string;
  threadId: string;
  reference: string;
  revises: boolean;
  status: InvoiceStatus;
  currency: string;
  lines: InvoiceLine[];
  goodsSubtotal: number;
  deliveryFee: number;
  fulfilment: 'DELIVERY' | 'PICKUP';
  deliveryDays: number | null;
  terms: string | null;
  validUntil: string;
  shipNote: string | null;
  autoReceiptAt: string | null;
}

/** What the customer reads: Montra's service fee only when there is one, the total he pays to Montra. */
export interface CustomerInvoice extends InvoiceBase {
  serviceFee: number;
  total: number;
  paymentRejectedReason: string | null;
  can: { pay: boolean; confirmReceipt: boolean; dispute: boolean };
  payment: { bankDetails: Record<string, string | undefined> | null; walletBalance: number; walletOk: boolean } | null;
}

/** What the trader reads: his own price in full; «awaitingMontra» until Montra confirms the payment. */
export interface TraderInvoice extends InvoiceBase {
  awaitingMontra: boolean;
  total: number;
  deliveryAddress: string | null;
  releaseAt: string | null;
  netToTrader: number;
  can: { withdraw: boolean; ship: boolean };
}

export interface InvoiceInput {
  lines: Array<{ name: string; qty: number; unitPrice: number }>;
  deliveryFee?: number;
  fulfilment?: 'DELIVERY' | 'PICKUP';
  deliveryDays?: number;
  terms?: string;
  validDays?: number;
}

export function invoiceGet<T extends CustomerInvoice | TraderInvoice>(id: string): Promise<T> {
  return request(`/market/chat/invoices/${enc(id)}`);
}
export function invoiceIssue(threadId: string, input: InvoiceInput): Promise<unknown> {
  return request(`/market/chat/threads/${enc(threadId)}/invoices`, { method: 'POST', body: input });
}
export function invoiceWithdraw(id: string): Promise<unknown> {
  return request(`/market/chat/invoices/${enc(id)}/withdraw`, { method: 'POST' });
}
export function invoiceShip(id: string, input: { note?: string }): Promise<unknown> {
  return request(`/market/chat/invoices/${enc(id)}/ship`, { method: 'POST', body: input });
}
export function invoicePayWallet(id: string, deliveryAddress?: string): Promise<unknown> {
  return request(`/market/chat/invoices/${enc(id)}/pay-wallet`, { method: 'POST', body: { deliveryAddress } });
}
export function invoiceReceipt(id: string, proofImageUrl: string, deliveryAddress?: string): Promise<unknown> {
  return request(`/market/chat/invoices/${enc(id)}/receipt`, { method: 'POST', body: { proofImageUrl, deliveryAddress } });
}
export function invoiceConfirmReceipt(id: string): Promise<unknown> {
  return request(`/market/chat/invoices/${enc(id)}/confirm-receipt`, { method: 'POST' });
}
export function invoiceDispute(id: string, reason: string): Promise<unknown> {
  return request(`/market/chat/invoices/${enc(id)}/dispute`, { method: 'POST', body: { reason } });
}
