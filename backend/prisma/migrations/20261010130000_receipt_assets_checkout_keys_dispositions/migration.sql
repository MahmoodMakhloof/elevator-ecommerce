-- Additive only: new nullable columns, a defaulted column, two new tables.
-- Safe to apply while the previous release is still serving (it never reads
-- or writes these), and safe for that release to keep running afterwards.
--
-- * uploaded_assets: who uploaded each file (receipt ownership, quota, orphan
--   cleanup). Files uploaded before this migration have no row and stay
--   readable through the records that reference them.
-- * wallet_topups.proofAssetId UNIQUE: one uploaded receipt backs at most one
--   top-up. Every existing row is NULL (MySQL allows many NULLs in a unique
--   index), so pre-existing duplicate receipt URLs cannot block this index.
-- * orders.checkoutKey/checkoutFingerprint + UNIQUE(userId, checkoutKey):
--   checkout idempotency. Existing orders are NULL.
-- * service_quotes.revision DEFAULT 1: existing quotes become revision 1.
-- * financial_dispositions: finance review of money left by a cancellation.
--
-- AlterTable
ALTER TABLE `orders` ADD COLUMN `checkoutFingerprint` CHAR(64) NULL,
    ADD COLUMN `checkoutKey` VARCHAR(100) NULL;

-- AlterTable
ALTER TABLE `wallet_topups` ADD COLUMN `proofAssetId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `service_quotes` ADD COLUMN `revision` INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE `financial_dispositions` (
    `id` VARCHAR(191) NOT NULL,
    `entityType` VARCHAR(40) NOT NULL,
    `entityId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `status` ENUM('AWAITING_REVIEW', 'REFUND_DUE', 'REFUNDED', 'RETAINED', 'NO_FUNDS_RECEIVED') NOT NULL DEFAULT 'AWAITING_REVIEW',
    `heldAmount` DECIMAL(19, 4) NOT NULL,
    `pendingReceipts` INTEGER NOT NULL DEFAULT 0,
    `refundAmount` DECIMAL(19, 4) NULL,
    `openedReason` TEXT NOT NULL,
    `openedById` VARCHAR(191) NOT NULL,
    `openedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `decisionNote` TEXT NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `refundReference` VARCHAR(120) NULL,
    `completedById` VARCHAR(191) NULL,
    `completedAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `financial_dispositions_status_idx`(`status`),
    UNIQUE INDEX `financial_dispositions_entityType_entityId_key`(`entityType`, `entityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `uploaded_assets` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('RECEIPT', 'IMAGE') NOT NULL,
    `filename` VARCHAR(191) NOT NULL,
    `uploaderId` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(191) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `attachedAt` DATETIME(3) NULL,
    `exclusiveTo` VARCHAR(191) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uploaded_assets_filename_key`(`filename`),
    INDEX `uploaded_assets_uploaderId_deletedAt_idx`(`uploaderId`, `deletedAt`),
    INDEX `uploaded_assets_kind_attachedAt_createdAt_idx`(`kind`, `attachedAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `orders_userId_checkoutKey_key` ON `orders`(`userId`, `checkoutKey`);

-- CreateIndex
CREATE UNIQUE INDEX `wallet_topups_proofAssetId_key` ON `wallet_topups`(`proofAssetId`);

