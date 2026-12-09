-- Growth item 1: founding traders. Additive only (nullable columns / defaults, one index).
ALTER TABLE `trader_profiles` ADD COLUMN `isFoundingTrader` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `foundingSince` DATETIME(3) NULL;
CREATE INDEX `trader_profiles_isFoundingTrader_countryCode_idx` ON `trader_profiles`(`isFoundingTrader`, `countryCode`);

ALTER TABLE `part_requests` ADD COLUMN `priorityReleaseAt` DATETIME(3) NULL;
CREATE INDEX `part_requests_priorityReleaseAt_idx` ON `part_requests`(`priorityReleaseAt`);

ALTER TABLE `market_trader_plans` ADD COLUMN `expiryNoticeFor` DATETIME(3) NULL;
