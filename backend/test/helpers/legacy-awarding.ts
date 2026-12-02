import { INestApplication } from '@nestjs/common';
import {
  __setManagedAwardingRetiredForTests,
  isManagedAwardingRetired,
  PROJECT_AWARDING_RETIRED_CODE,
} from '../../src/projects/managed-awarding';
import { ProjectsService } from '../../src/projects/projects.service';
import { ProjectQuotesService } from '../../src/projects/project-quotes.service';

/**
 * Montra-managed project awarding (offers → admin quote → customer accept) was
 * retired on 2026-11-30 (docs/BOM_TOOL.md, src/projects/managed-awarding.ts):
 * its HTTP routes answer 410 PROJECT_AWARDING_RETIRED. Projects awarded BEFORE
 * that date still exist and are still read through live routes
 * (GET /projects/:id, /projects/:id/orders, /projects/:id/quote, the admin
 * offers view, /trader/project-orders/*), so the privacy guarantees on those
 * reads stay under test.
 *
 * These helpers build such HISTORY fixtures through the real (retired) service
 * code, re-enabled with the same test hook the unit specs use. The customer
 * accept / reject routes throw 410 in the controller, so those steps call the
 * service directly. Always pair enableLegacyAwarding() with
 * restoreRetiredAwarding() (afterAll / finally).
 */
export function enableLegacyAwarding(): void {
  __setManagedAwardingRetiredForTests(false);
}

export function restoreRetiredAwarding(): void {
  __setManagedAwardingRetiredForTests(true);
}

/**
 * Runs `fn` with the legacy awarding paths enabled, then puts the switch back
 * to what it was (so it nests inside a block that called enableLegacyAwarding()).
 */
export async function withLegacyAwarding<T>(fn: () => Promise<T>): Promise<T> {
  const wasRetired = isManagedAwardingRetired();
  enableLegacyAwarding();
  try {
    return await fn();
  } finally {
    __setManagedAwardingRetiredForTests(wasRetired);
  }
}

/**
 * What the retired `POST /projects/:id/accept-offer` (and `quote/accept`)
 * used to do: the controller only delegated to ProjectsService.acceptOffer.
 * The result is JSON round-tripped so it looks like the HTTP body did.
 */
export async function legacyAcceptQuote(
  app: INestApplication,
  projectId: string,
  customerId: string,
  quoteId: string,
): Promise<any> {
  const res = await withLegacyAwarding(() =>
    app.get(ProjectsService, { strict: false }).acceptOffer(projectId, customerId, quoteId),
  );
  return JSON.parse(JSON.stringify(res));
}

/** What the retired `POST /projects/:id/quote/reject` used to do. */
export async function legacyRejectQuote(
  app: INestApplication,
  projectId: string,
  customerId: string,
  reason: string,
): Promise<any> {
  const res = await withLegacyAwarding(() =>
    app.get(ProjectQuotesService, { strict: false }).reject(projectId, customerId, reason),
  );
  return JSON.parse(JSON.stringify(res));
}

/** Asserts a supertest response is the managed-awarding 410. */
export function expectAwardingRetired(res: { status: number; body: any }): void {
  expect(res.status).toBe(410);
  expect(res.body.code).toBe(PROJECT_AWARDING_RETIRED_CODE);
}
