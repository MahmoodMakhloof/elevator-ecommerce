-- Backfill: `service_coverage` was introduced empty by
-- 20260922120000_service_coverage. Coverage rows are otherwise only created
-- by prisma/seed.ts, which is NOT run on production deploys — so without
-- this backfill, every governorate would have zero coverage rows for every
-- service type, and ServiceCoverageService.resolveFee/listPublic would
-- reject every booking / return an empty governorate list.
--
-- This creates one enabled row (isEnabled = true, inspectionFee = NULL, so
-- it falls back to the settings default) for every existing `sections` row
-- x each ServiceType, skipping any (sectionId, type) pair that already
-- exists. Idempotent via NOT EXISTS against the unique
-- (sectionId, type) index, so re-running this migration never duplicates
-- rows. `id` uses MySQL's UUID() since Prisma's uuid() default is applied
-- in application code, not in the database, and no prior migration in this
-- repo backfills data (so there is no established SQL id-generation
-- precedent to follow).

INSERT INTO `service_coverage` (`id`, `sectionId`, `type`, `isEnabled`, `inspectionFee`, `createdAt`, `updatedAt`)
SELECT UUID(), s.`id`, 'NEW_INSTALLATION', true, NULL, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `sections` s
WHERE NOT EXISTS (
    SELECT 1 FROM `service_coverage` sc
    WHERE sc.`sectionId` = s.`id` AND sc.`type` = 'NEW_INSTALLATION'
);

INSERT INTO `service_coverage` (`id`, `sectionId`, `type`, `isEnabled`, `inspectionFee`, `createdAt`, `updatedAt`)
SELECT UUID(), s.`id`, 'REPAIR', true, NULL, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `sections` s
WHERE NOT EXISTS (
    SELECT 1 FROM `service_coverage` sc
    WHERE sc.`sectionId` = s.`id` AND sc.`type` = 'REPAIR'
);

INSERT INTO `service_coverage` (`id`, `sectionId`, `type`, `isEnabled`, `inspectionFee`, `createdAt`, `updatedAt`)
SELECT UUID(), s.`id`, 'MAINTENANCE_CONTRACT', true, NULL, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `sections` s
WHERE NOT EXISTS (
    SELECT 1 FROM `service_coverage` sc
    WHERE sc.`sectionId` = s.`id` AND sc.`type` = 'MAINTENANCE_CONTRACT'
);

INSERT INTO `service_coverage` (`id`, `sectionId`, `type`, `isEnabled`, `inspectionFee`, `createdAt`, `updatedAt`)
SELECT UUID(), s.`id`, 'MODERNIZATION', true, NULL, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `sections` s
WHERE NOT EXISTS (
    SELECT 1 FROM `service_coverage` sc
    WHERE sc.`sectionId` = s.`id` AND sc.`type` = 'MODERNIZATION'
);
