/**
 * «بانتظار إجابتك»: every deal question and rating waiting for the signed-in
 * user, in one list (backend pending-answers/: GET /me/pending-answers).
 * Read-only: each item is answered on its own feature's screen, so the apps
 * route by `type` + `id` (+ `context`).
 */

import { http } from './http';
import type { IsoDate } from './types';

export type PendingAnswerType =
  | 'MARKET_DEAL'
  | 'JOB_DEAL'
  | 'PROFILE_DEAL'
  | 'USED_DEAL'
  | 'RATE_TRADER'
  | 'RATE_PROVIDER'
  | 'RATE_TENDER';

export const PENDING_ANSWER_TYPES: readonly PendingAnswerType[] = [
  'MARKET_DEAL',
  'JOB_DEAL',
  'PROFILE_DEAL',
  'USED_DEAL',
  'RATE_TRADER',
  'RATE_PROVIDER',
  'RATE_TENDER',
];

export interface PendingAnswer {
  type: PendingAnswerType;
  /**
   * MARKET_DEAL: request id · JOB_DEAL: job id · PROFILE_DEAL / RATE_PROVIDER: provider reveal id ·
   * USED_DEAL: used reveal id · RATE_TRADER: offer id · RATE_TENDER: tender id.
   */
  id: string;
  title: string;
  /** Web path of the answering page (the apps route by type + id instead). */
  link: string;
  /** When it was asked (newest first). */
  dueAt: IsoDate;
  /**
   * MARKET_DEAL `noReveal` ('true' | 'false'), PROFILE_DEAL / RATE_PROVIDER `providerId` (+ `jobId`),
   * USED_DEAL `listingId`, RATE_TRADER `requestId`.
   */
  context?: Record<string, string>;
}

export interface PendingAnswers {
  items: PendingAnswer[];
  total: number;
  counts: Record<PendingAnswerType, number>;
}

export function list(signal?: AbortSignal): Promise<PendingAnswers> {
  return http.get<PendingAnswers>('/me/pending-answers', undefined, { signal });
}
