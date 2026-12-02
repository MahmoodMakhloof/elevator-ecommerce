import { GoneException } from "@nestjs/common";

/**
 * Montra-managed awarding (ترسية by Montra) was retired on 2026-11-30 and its
 * code removed in reorg phase 1 (docs/ARCHIVE.md): projects are a FREE
 * spec→BOM tool (docs/BOM_TOOL.md). Offers, Montra quotations and project
 * orders live on only as archive_* tables.
 *
 * The routes old app builds may still call answer 410 Gone with code
 * PROJECT_AWARDING_RETIRED (kept for one release, then deleted):
 * POST /projects/:id/quote/accept|reject, POST /projects/:id/accept-offer,
 * POST /projects/:id/generate-offers, GET /projects/:id/quote|orders|offers,
 * /trader/project-orders/*, GET /traders/projects/my-projects[/:id].
 */
export const PROJECT_AWARDING_RETIRED_CODE = "PROJECT_AWARDING_RETIRED";

export function managedAwardingGone(): GoneException {
  return new GoneException({
    statusCode: 410,
    error: "Gone",
    code: PROJECT_AWARDING_RETIRED_CODE,
    message:
      "Montra no longer collects supplier offers or awards projects. Export the BOM to Excel or convert the project into a tender.",
  });
}
