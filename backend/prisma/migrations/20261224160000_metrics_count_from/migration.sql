-- «المؤشرات» starts counting from now: what was recorded before (trial visits, crawlers) stays in the
-- table and can still be shown, but no longer adds up. Only where something was already recorded, so a
-- new database starts with no such mark. Nothing is deleted.
INSERT INTO `system_settings` (`id`, `key`, `value`, `category`, `createdAt`, `updatedAt`)
SELECT UUID(), 'analytics.countFrom', DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.000Z'), 'analytics', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)
FROM DUAL
WHERE EXISTS (SELECT 1 FROM `analytics_events`)
  AND NOT EXISTS (SELECT 1 FROM `system_settings` WHERE `key` = 'analytics.countFrom');
