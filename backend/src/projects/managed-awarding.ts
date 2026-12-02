import { GoneException } from "@nestjs/common";

/**
 * Montra-managed awarding (ترسية by Montra) is retired (owner decision,
 * 2026-11-30, docs/BOM_TOOL.md). Projects are now a FREE spec→BOM tool; the
 * customer exports the BOM to Excel or turns it into a tender (مناقصة,
 * backend/src/tenders) and awards it themselves.
 *
 * What is retired for NEW use (410 Gone, code PROJECT_AWARDING_RETIRED):
 * - generating supplier offers for a project (OffersService.generateOffers),
 * - publishing a Montra quotation (ProjectQuotesService.publish),
 * - accepting / rejecting a quotation (ProjectsService.acceptOffer,
 *   ProjectQuotesService.reject).
 *
 * What stays readable (history): GET /projects/:id (+ project orders),
 * GET /projects/:id/quote, the admin offers view, ProjectOrder screens, and
 * the trader's fulfilment of project orders that already exist. No table is
 * dropped.
 */
export const PROJECT_AWARDING_RETIRED_CODE = "PROJECT_AWARDING_RETIRED";

let retired = true;

/**
 * Test hook for the legacy specs that still exercise the retired code paths
 * (kept so the historical behaviour stays documented and the code can be
 * re-enabled deliberately). Production never calls this.
 */
export function __setManagedAwardingRetiredForTests(value: boolean): void {
  retired = value;
}

export function isManagedAwardingRetired(): boolean {
  return retired;
}

export function managedAwardingGone(): GoneException {
  return new GoneException({
    statusCode: 410,
    error: "Gone",
    code: PROJECT_AWARDING_RETIRED_CODE,
    message:
      "Montra no longer collects supplier offers or awards projects. Export the BOM to Excel or convert the project into a tender.",
  });
}

/** Throws 410 Gone while managed awarding is retired. */
export function assertManagedAwardingAvailable(): void {
  if (retired) throw managedAwardingGone();
}
