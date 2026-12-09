-- Growth item 8: featured trader placement («ظهور مميز»). Additive only: one new table.

-- CreateTable
CREATE TABLE `market_featured_placements` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `countryCode` CHAR(2) NOT NULL,
    `months` INTEGER NOT NULL,
    `amount` DECIMAL(15, 3) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `method` VARCHAR(20) NOT NULL,
    `status` ENUM('PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `referenceCode` VARCHAR(191) NOT NULL,
    `proofImageUrl` VARCHAR(500) NULL,
    `proofAssetId` VARCHAR(191) NULL,
    `walletTransactionId` VARCHAR(191) NULL,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `market_featured_placements_referenceCode_key`(`referenceCode`),
    UNIQUE INDEX `market_featured_placements_proofAssetId_key`(`proofAssetId`),
    UNIQUE INDEX `market_featured_placements_walletTransactionId_key`(`walletTransactionId`),
    INDEX `market_featured_placements_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `market_featured_placements_traderId_createdAt_idx`(`traderId`, `createdAt`),
    INDEX `market_featured_category_country_status_ends_idx`(`categoryId`, `countryCode`, `status`, `endsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
