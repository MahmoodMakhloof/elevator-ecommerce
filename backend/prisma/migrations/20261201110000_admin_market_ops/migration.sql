-- Open market admin operations: moderation (hide requests/offers, mute traders,
-- invite traders), reports/disputes, and partner applications from any country.
-- Additive only: every new column is NULLable or has a default.

-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `marketMutedAt` DATETIME(3) NULL,
    ADD COLUMN `marketMutedUntil` DATETIME(3) NULL,
    ADD COLUMN `marketMuteReason` TEXT NULL,
    ADD COLUMN `marketMutedById` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `trader_profiles_marketMutedAt_idx` ON `trader_profiles`(`marketMutedAt`);

-- AlterTable
ALTER TABLE `part_requests` ADD COLUMN `hiddenAt` DATETIME(3) NULL,
    ADD COLUMN `hiddenReason` TEXT NULL,
    ADD COLUMN `hiddenById` VARCHAR(191) NULL,
    ADD COLUMN `redispatchedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `part_request_dispatches` ADD COLUMN `invitedById` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `part_offers` ADD COLUMN `hiddenAt` DATETIME(3) NULL,
    ADD COLUMN `hiddenReason` TEXT NULL,
    ADD COLUMN `hiddenById` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `partner_applications` ADD COLUMN `phoneVerifiedAt` DATETIME(3) NULL,
    ADD COLUMN `countryCode` CHAR(2) NOT NULL DEFAULT 'EG',
    ADD COLUMN `regionId` VARCHAR(191) NULL,
    ADD COLUMN `categoryIds` JSON NULL,
    ADD COLUMN `servedCountries` JSON NULL,
    ADD COLUMN `traderId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `partner_applications_countryCode_status_idx` ON `partner_applications`(`countryCode`, `status`);

-- CreateTable
CREATE TABLE `market_reports` (
    `id` VARCHAR(191) NOT NULL,
    `reporterUserId` VARCHAR(191) NOT NULL,
    `reporterSide` VARCHAR(10) NOT NULL,
    `targetType` ENUM('OFFER', 'TRADER', 'REQUEST', 'CUSTOMER') NOT NULL,
    `requestId` VARCHAR(191) NULL,
    `offerId` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NULL,
    `targetUserId` VARCHAR(191) NULL,
    `countryCode` CHAR(2) NULL,
    `reason` ENUM('SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'NO_RESPONSE', 'PROHIBITED', 'OTHER') NOT NULL,
    `note` TEXT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `action` ENUM('NONE', 'HIDE_CONTENT', 'MUTE_TRADER', 'HIDE_REVIEW') NULL,
    `resolutionNote` TEXT NULL,
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `market_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `market_reports_countryCode_status_idx`(`countryCode`, `status`),
    INDEX `market_reports_reporterUserId_createdAt_idx`(`reporterUserId`, `createdAt`),
    INDEX `market_reports_traderId_idx`(`traderId`),
    INDEX `market_reports_requestId_idx`(`requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
