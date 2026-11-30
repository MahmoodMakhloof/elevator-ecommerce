-- Open market: multi-line quote requests (parts and services), per-line offer
-- prices with a total, and private files on requests/offers.
-- Additive only. Existing single-part requests keep `lines` NULL and are read as
-- one line (read-time adapter in open-market/market-lines.ts); no backfill.

-- AlterTable
ALTER TABLE `part_requests` ADD COLUMN `lines` JSON NULL,
    ADD COLUMN `lineCount` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `attachments` JSON NULL;

-- AlterTable
ALTER TABLE `part_offers` ADD COLUMN `lineItems` JSON NULL,
    ADD COLUMN `attachment` JSON NULL;

-- CreateTable
CREATE TABLE `part_request_categories` (
    `requestId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,

    INDEX `part_request_categories_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`requestId`, `categoryId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `market_files` (
    `id` VARCHAR(191) NOT NULL,
    `filename` VARCHAR(64) NOT NULL,
    `uploaderId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `market_files_filename_key`(`filename`),
    INDEX `market_files_uploaderId_createdAt_idx`(`uploaderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `part_request_categories` ADD CONSTRAINT `part_request_categories_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `part_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
