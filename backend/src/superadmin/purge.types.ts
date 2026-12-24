import { Prisma, PurgeTargetKind } from '@prisma/client';
import { DELETED_ACCOUNT_NAME } from '../users/account-anonymizer';
import type { StoredFile } from './footprint/footprint';

/** The interactive-transaction client every purge step runs on. */
export type PurgeTx = Prisma.TransactionClient;

/**
 * An unsafe condition found during preview.
 *
 * BLOCK refuses the purge unless the caller passes `force`. WARN is displayed
 * and never gates. Whatever is reported here is stored verbatim on the audit
 * row, so a later investigation can see exactly what was overridden.
 */
export interface Blocker {
  code: string;
  severity: 'WARN' | 'BLOCK';
  count: number;
  messageAr: string;
  messageEn: string;
}

/** Rows removed (or scrubbed), keyed by model name. */
export type PurgeCounts = Record<string, number>;

export interface PurgeTarget<Scope> {
  readonly kind: PurgeTargetKind;

  /**
   * Human-identifying text the operator must retype to confirm. Company name
   * for a trader, email for a user, order number for an order.
   */
  label(tx: PurgeTx, id: string): Promise<string>;

  /**
   * Gathers every id in the subtree, once. Preview and execution both run off
   * this same result so they can never disagree about what is in scope.
   */
  collect(tx: PurgeTx, id: string): Promise<Scope>;

  blockers(tx: PurgeTx, scope: Scope): Promise<Blocker[]>;

  /** Row counts for the preview, derived from the collected scope. */
  counts(scope: Scope): PurgeCounts;

  /** Full subtree serialised before deletion. PURGE mode only. */
  snapshot(tx: PurgeTx, scope: Scope): Promise<Record<string, unknown>>;

  /** Irreversible hard delete, leaf-first. */
  purge(tx: PurgeTx, scope: Scope): Promise<PurgeCounts>;

  /** Stored files a purge removes, once its transaction has committed. */
  files?(scope: Scope): StoredFile[];

  /** Identity scrubbed, financial history left attached. */
  anonymize(tx: PurgeTx, scope: Scope): Promise<PurgeCounts>;
}

/**
 * How a user is named in the list and retyped to confirm: e-mail, else sign-in
 * phone. An anonymized account has neither (its placeholder e-mail is a UUID
 * nobody can type on a phone), so it goes by its new name and four letters.
 */
export function userLabel(u: { id: string; email: string | null; loginPhone: string | null; anonymizedAt: Date | null }): string {
  if (u.anonymizedAt) return `${DELETED_ACCOUNT_NAME} ${u.id.slice(0, 4)}`;
  return u.email ?? u.loginPhone ?? u.id;
}

/** Sums a list of deleteMany results into a counts map under one key. */
export function countOf(...results: Array<{ count: number }>): number {
  return results.reduce((sum, r) => sum + r.count, 0);
}

/** Drops zero-valued entries so the preview only shows what is actually there. */
export function pruneCounts(counts: PurgeCounts): PurgeCounts {
  return Object.fromEntries(Object.entries(counts).filter(([, v]) => v > 0));
}
