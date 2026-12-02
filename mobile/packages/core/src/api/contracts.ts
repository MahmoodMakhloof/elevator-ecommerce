/**
 * OWNER: agent "COMPLETE-SERVICES". Maintenance contracts (عقود الصيانة),
 * deal confirmation («اتفقت مع مين؟ بكام؟») and provider trust badges.
 * Backend: backend/src/service-jobs/service-contracts.*, service-deals.service.ts.
 * Docs: docs/SERVICES.md "Maintenance contracts", "Deal confirmation", "Trust badges".
 */

import { http } from './http';
import type { IsoDate } from './types';

export type BadgeCode = 'CONFIRMED_DEALS' | 'FAST_RESPONSE' | 'VETERAN' | 'MAINTENANCE_CONTRACTS' | 'VERIFIED_RATINGS';
export interface TrustView {
  memberSince: IsoDate;
  confirmedDeals: number;
  responseMinutes: number | null;
  response: 'UNDER_HOUR' | 'SAME_DAY' | 'WITHIN_DAYS' | null;
  /** % of counted ratings from a confirmed deal («صفقة مؤكدة»). */
  dealRatingShare: number | null;
  activeContracts: number;
  badges: BadgeCode[];
}

export type DealAnswer = 'HIRED' | 'HIRED_ELSEWHERE' | 'NOT_YET' | 'NO_DEAL';
export const DEAL_ANSWERS: DealAnswer[] = ['HIRED', 'HIRED_ELSEWHERE', 'NOT_YET', 'NO_DEAL'];
export interface DealView {
  id: string | null;
  revealId?: string;
  answer: DealAnswer | null;
  providerId: string | null;
  price: number | null;
  currency: string | null;
  note: string | null;
  asked: boolean;
  answeredAt: IsoDate | null;
  pending: boolean;
  options: Array<{ id: string; displayName: string; logo: string | null }>;
}
export interface DealInput {
  answer: DealAnswer;
  providerId?: string;
  price?: number;
  note?: string;
}

export type ContractStatus = 'PROPOSED' | 'ACTIVE' | 'DECLINED' | 'WITHDRAWN' | 'EXPIRED' | 'CANCELLED' | 'COMPLETED';
export type VisitStatus = 'SCHEDULED' | 'LOGGED' | 'CONFIRMED' | 'DISPUTED' | 'MISSED' | 'CANCELLED';
export interface PartDraft {
  title: string;
  description: string;
  countryCode: string;
  regionId?: string;
  city?: string;
  brand?: string;
}
export interface VisitIssue {
  index: number;
  title: string;
  description: string | null;
  needsPart: boolean;
  partRequestId: string | null;
  partRequestDraft: PartDraft | null;
}
export interface ContractVisit {
  id: string;
  seq: number;
  dueDate: IsoDate;
  status: VisitStatus;
  visitedAt: IsoDate | null;
  notes: string | null;
  photos: string[];
  issues: VisitIssue[];
  loggedAt: IsoDate | null;
  confirmedAt: IsoDate | null;
  confirmedBy: 'CUSTOMER' | 'AUTO' | null;
  disputeNote: string | null;
  canLog: boolean;
  canConfirm: boolean;
}
export interface PartyContact {
  name?: string | null;
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
}
export interface Contract {
  id: string;
  reference: string;
  status: ContractStatus;
  provider: { id: string; kind: 'TECHNICIAN' | 'COMPANY'; displayName: string; logo: string | null; rating: number; ratingCount: number; countryCode: string };
  jobId: string | null;
  renewalOfId: string | null;
  elevatorsCount: number;
  buildingAddress: string;
  brand: string | null;
  countryCode: string;
  city: string | null;
  monthlyPrice: number;
  currency: string;
  currencyDecimals: number;
  totalValue: number;
  visitsPerMonth: number;
  months: number;
  startDate: IsoDate;
  endDate: IsoDate;
  terms: string | null;
  billing: 'OFF_PLATFORM' | 'IN_APP';
  createdAt: IsoDate;
  acceptedAt: IsoDate | null;
  declineReason: string | null;
  cancelledAt: IsoDate | null;
  cancelledBy: 'CUSTOMER' | 'PROVIDER' | 'ADMIN' | null;
  cancelReason: string | null;
  proposalExpiresAt: IsoDate | null;
  summary: { total: number; scheduled: number; logged: number; confirmed: number; disputed: number; missed: number; cancelled: number; overdue: number; nextDue: IsoDate | null };
  visits?: ContractVisit[];
  customerContact: PartyContact | null;
  providerContact: PartyContact | null;
  can: { accept: boolean; decline: boolean; withdraw: boolean; cancel: boolean; renew: boolean };
}
export interface ContractPage {
  items: Contract[];
  total: number;
  page: number;
  limit: number;
}
export interface ProposeInput {
  jobId?: string;
  revealId?: string;
  customerPhone?: string;
  elevatorsCount: number;
  buildingAddress: string;
  brand?: string;
  countryCode?: string;
  city?: string;
  monthlyPrice: number;
  visitsPerMonth: number;
  months: number;
  startDate: string;
  terms?: string;
}
export interface Candidate {
  kind: 'JOB' | 'PROFILE';
  jobId?: string;
  revealId?: string;
  reference?: string;
  title?: string;
  city?: string | null;
  countryCode?: string;
  brand?: string | null;
  category?: { nameAr: string; nameEn: string };
  contactedAt: IsoDate;
}
export interface LogVisitInput {
  visitedAt: string;
  notes?: string;
  photos?: string[];
  issues?: Array<{ title: string; description?: string; needsPart?: boolean }>;
}

// ── customer «عقودي» ─────────────────────────────────────────────────────────
export function myContracts(q: { status?: ContractStatus; page?: number } = {}, signal?: AbortSignal): Promise<ContractPage> {
  return http.get('/service-contracts', { status: q.status, page: q.page, limit: 20 }, { signal });
}
export function getContract(id: string, signal?: AbortSignal): Promise<Contract> {
  return http.get(`/service-contracts/${encodeURIComponent(id)}`, undefined, { signal });
}
export function acceptContract(id: string): Promise<Contract> {
  return http.post(`/service-contracts/${encodeURIComponent(id)}/accept`);
}
export function declineContract(id: string, reason?: string): Promise<Contract> {
  return http.post(`/service-contracts/${encodeURIComponent(id)}/decline`, { reason });
}
export function cancelContract(id: string, reason: string): Promise<Contract> {
  return http.post(`/service-contracts/${encodeURIComponent(id)}/cancel`, { reason });
}
export function confirmVisit(id: string, visitId: string): Promise<Contract> {
  return http.post(`/service-contracts/${encodeURIComponent(id)}/visits/${encodeURIComponent(visitId)}/confirm`);
}
export function disputeVisit(id: string, visitId: string, note: string): Promise<Contract> {
  return http.post(`/service-contracts/${encodeURIComponent(id)}/visits/${encodeURIComponent(visitId)}/dispute`, { note });
}
/**
 * Links a part request the customer already posted to the visit issue it came
 * from (optional: the app opens the request form pre-filled with
 * `partRequestDraft`, and the customer reviews and sends it themselves).
 */
export function linkPartRequest(id: string, visitId: string, index: number, partRequestId: string): Promise<Contract> {
  return http.post(`/service-contracts/${encodeURIComponent(id)}/visits/${encodeURIComponent(visitId)}/issues/${index}/part-request`, { partRequestId });
}

// ── provider «عقود الصيانة» ──────────────────────────────────────────────────
export function providerContracts(q: { status?: ContractStatus; page?: number } = {}, signal?: AbortSignal): Promise<ContractPage> {
  return http.get('/provider/contracts', { status: q.status, page: q.page, limit: 20 }, { signal });
}
export function providerContract(id: string, signal?: AbortSignal): Promise<Contract> {
  return http.get(`/provider/contracts/${encodeURIComponent(id)}`, undefined, { signal });
}
export function candidates(signal?: AbortSignal): Promise<{ items: Candidate[] }> {
  return http.get('/provider/contracts/candidates', undefined, { signal });
}
export function propose(input: ProposeInput): Promise<Contract> {
  return http.post('/provider/contracts', input);
}
export function withdraw(id: string): Promise<Contract> {
  return http.post(`/provider/contracts/${encodeURIComponent(id)}/withdraw`);
}
export function providerCancel(id: string, reason: string): Promise<Contract> {
  return http.post(`/provider/contracts/${encodeURIComponent(id)}/cancel`, { reason });
}
export function renew(id: string, input: { monthlyPrice?: number; visitsPerMonth?: number; months?: number; terms?: string } = {}): Promise<Contract> {
  return http.post(`/provider/contracts/${encodeURIComponent(id)}/renew`, input);
}
export function logVisit(id: string, visitId: string, input: LogVisitInput): Promise<Contract> {
  return http.put(`/provider/contracts/${encodeURIComponent(id)}/visits/${encodeURIComponent(visitId)}`, input);
}

// ── deals ───────────────────────────────────────────────────────────────────
export function pendingDeals(signal?: AbortSignal): Promise<{ items: Array<DealView & { kind: 'JOB' | 'PROFILE'; job?: { id: string; title: string; reference: string } | null }> }> {
  return http.get('/service-jobs/deals/pending', undefined, { signal });
}
export function answerJobDeal(jobId: string, input: DealInput): Promise<DealView> {
  return http.post(`/service-jobs/${encodeURIComponent(jobId)}/deal`, input);
}
export function answerRevealDeal(revealId: string, input: DealInput): Promise<DealView> {
  return http.post(`/providers/reveals/${encodeURIComponent(revealId)}/deal`, input);
}
