-- Market completeness (agent COMPLETE-MARKET): deal confirmation, no-response rescue,
-- «أقبل قطع مستعملة», open-market profit switch (plans + subscriptions), used-market
-- duplicate photos and «اتباع خلاص», WhatsApp bot quote requests. Additive only.

-- AlterEnum (MarketReportReason is shared by three report tables)
ALTER TABLE `market_reports` MODIFY `reason` ENUM('SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'NO_RESPONSE', 'PROHIBITED', 'OTHER', 'ALREADY_SOLD') NOT NULL;
ALTER TABLE `service_reports` MODIFY `reason` ENUM('SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'NO_RESPONSE', 'PROHIBITED', 'OTHER', 'ALREADY_SOLD') NOT NULL;
ALTER TABLE `used_reports` MODIFY `reason` ENUM('SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'NO_RESPONSE', 'PROHIBITED', 'OTHER', 'ALREADY_SOLD') NOT NULL;

-- AlterTable
ALTER TABLE `part_requests` ADD COLUMN `dealAskedAt` DATETIME(3) NULL,
    ADD COLUMN `dealAskCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `rescueAt` DATETIME(3) NULL,
    ADD COLUMN `acceptUsed` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `usedWantedId` VARCHAR(191) NULL,
    ADD COLUMN `usedNotifiedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `used_contact_reveals` ADD COLUMN `dealAskedAt` DATETIME(3) NULL,
    ADD COLUMN `dealAskCount` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `used_listings` ADD COLUMN `duplicateFlag` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `duplicateOfId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `market_deals` (
    `id` VARCHAR(191) NOT NULL,
    `market` VARCHAR(10) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NULL,
    `offerId` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NULL,
    `listingId` VARCHAR(191) NULL,
    `sellerUserId` VARCHAR(191) NULL,
    `outcome` ENUM('BOUGHT', 'NOT_YET', 'BOUGHT_ELSEWHERE', 'GAVE_UP') NOT NULL,
    `amount` DECIMAL(15, 3) NULL,
    `currency` VARCHAR(3) NULL,
    `countryCode` CHAR(2) NOT NULL,
    `source` VARCHAR(10) NOT NULL DEFAULT 'PROMPT',
    `answeredAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `market_deals_requestId_key`(`requestId`),
    INDEX `market_deals_traderId_outcome_idx`(`traderId`, `outcome`),
    INDEX `market_deals_sellerUserId_outcome_idx`(`sellerUserId`, `outcome`),
    INDEX `market_deals_market_countryCode_answeredAt_idx`(`market`, `countryCode`, `answeredAt`),
    UNIQUE INDEX `market_deals_listingId_userId_key`(`listingId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `market_trader_plans` (
    `traderId` VARCHAR(191) NOT NULL,
    `tier` VARCHAR(12) NOT NULL DEFAULT 'FREE',
    `subscribedUntil` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`traderId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `market_subscriptions` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `months` INTEGER NOT NULL,
    `amount` DECIMAL(15, 3) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `countryCode` CHAR(2) NOT NULL,
    `method` VARCHAR(20) NOT NULL,
    `status` ENUM('PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `referenceCode` VARCHAR(191) NOT NULL,
    `proofImageUrl` VARCHAR(500) NULL,
    `proofAssetId` VARCHAR(191) NULL,
    `walletTransactionId` VARCHAR(191) NULL,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `market_subscriptions_referenceCode_key`(`referenceCode`),
    UNIQUE INDEX `market_subscriptions_proofAssetId_key`(`proofAssetId`),
    UNIQUE INDEX `market_subscriptions_walletTransactionId_key`(`walletTransactionId`),
    INDEX `market_subscriptions_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `market_subscriptions_traderId_createdAt_idx`(`traderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `used_listing_image_hashes` (
    `id` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NOT NULL,
    `sellerUserId` VARCHAR(191) NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `used_listing_image_hashes_sha256_idx`(`sha256`),
    UNIQUE INDEX `used_listing_image_hashes_listingId_sha256_key`(`listingId`, `sha256`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_market_photos` (
    `id` VARCHAR(191) NOT NULL,
    `chatId` VARCHAR(64) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_market_photos_chatId_createdAt_idx`(`chatId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_market_drafts` (
    `id` VARCHAR(191) NOT NULL,
    `chatId` VARCHAR(64) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `payload` JSON NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `postedAt` DATETIME(3) NULL,
    `postedId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_market_drafts_chatId_createdAt_idx`(`chatId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
