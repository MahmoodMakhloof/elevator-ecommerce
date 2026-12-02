-- Open market (MARKET-CORE): rating integrity, request lifecycle (edit, extend,
-- repost, expiry notice), dispatch out of the request path, backfill to traders
-- who enable a category/country, offer price history, global OTP cap index.
-- Additive only: every new column is NULLable or has a default. Existing
-- dispatch rows keep notifyPending = false (they were notified inline).

-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `ratingCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `marketBackfillDueAt` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `trader_profiles_marketBackfillDueAt_idx` ON `trader_profiles`(`marketBackfillDueAt`);

-- AlterTable
ALTER TABLE `reviews` ADD COLUMN `excludedReason` VARCHAR(40) NULL;

-- CreateIndex
CREATE INDEX `phone_otps_createdAt_idx` ON `phone_otps`(`createdAt`);

-- AlterTable
ALTER TABLE `part_requests` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `extendedAt` DATETIME(3) NULL,
    ADD COLUMN `repostOfId` VARCHAR(191) NULL,
    ADD COLUMN `expiryNoticeAt` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `part_requests_status_expiryNoticeAt_idx` ON `part_requests`(`status`, `expiryNoticeAt`);

-- AlterTable
ALTER TABLE `part_request_dispatches` ADD COLUMN `notifyPending` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `notifiedAt` DATETIME(3) NULL,
    ADD COLUMN `backfill` BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX `part_request_dispatches_notifyPending_createdAt_idx` ON `part_request_dispatches`(`notifyPending`, `createdAt`);

-- AlterTable
ALTER TABLE `part_offers` ADD COLUMN `priceHistory` JSON NULL,
    ADD COLUMN `priceUpdatedAt` DATETIME(3) NULL;

-- Data: requests that already ended are not announced as "expired" after deploy.
UPDATE `part_requests` SET `expiryNoticeAt` = CURRENT_TIMESTAMP(3) WHERE `status` <> 'OPEN';

-- Data: the rating count (one per customer; the next rating recomputes it exactly).
UPDATE `trader_profiles` t SET `ratingCount` = (
    SELECT COUNT(DISTINCT r.`userId`) FROM `reviews` r WHERE r.`traderId` = t.`id` AND r.`isPublic` = true
);
