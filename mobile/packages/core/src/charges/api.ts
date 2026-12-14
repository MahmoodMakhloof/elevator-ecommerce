/** «فواتير مونترا»: the invoices Montra issued to me (backend/src/platform-charges, `me/platform-charges`). Same API the web page /account/charges uses. */
import { request } from '../api/http';

export type ChargeStatus = 'PENDING' | 'RECEIPT_SUBMITTED' | 'CONFIRMED' | 'CANCELLED' | 'VOID' | string;

export interface Charge {
  id: string;
  kind: string;
  description: string;
  amount: number;
  currency: string;
  status: ChargeStatus;
  method: string | null;
  referenceCode: string;
  hasReceipt: boolean;
  rejectionReason: string | null;
  dueAt: string | null;
  overdue: boolean;
  createdAt: string;
  confirmedAt?: string | null;
  canCancel: boolean;
}

export interface ChargesList {
  items: Charge[];
  total: number;
  open: Array<{ currency: string; count: number; total: number }>;
  methods: { wallet: boolean; walletCurrency: string; bankTransfer?: boolean };
  walletBalance: number;
  bankDetails: Record<string, unknown> | null;
}

const enc = encodeURIComponent;

export function chargesList(signal?: AbortSignal): Promise<ChargesList> {
  return request('/me/platform-charges', { query: { pageSize: 100 }, signal });
}

export function chargeGet(id: string, signal?: AbortSignal): Promise<Charge> {
  return request(`/me/platform-charges/${enc(id)}`, { signal });
}

/** Attach the transfer receipt (upload it with uploadReceipt first). */
export function chargeReceipt(id: string, proofImageUrl: string): Promise<Charge> {
  return request(`/me/platform-charges/${enc(id)}/receipt`, { method: 'POST', body: { proofImageUrl } });
}

export function chargePayWallet(id: string): Promise<Charge> {
  return request(`/me/platform-charges/${enc(id)}/pay-wallet`, { method: 'POST' });
}

export function chargeCancel(id: string): Promise<Charge> {
  return request(`/me/platform-charges/${enc(id)}/cancel`, { method: 'POST' });
}
