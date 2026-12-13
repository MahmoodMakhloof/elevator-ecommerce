-- Stage 2 money paths: "supplier pays Montra" invoices (used-market featured, contract commission). Additive only.
-- AlterTable
ALTER TABLE `service_contracts` ADD COLUMN `commissionPercent` DECIMAL(5, 2) NULL;
-- CreateTable
CREATE TABLE `platform_charges` (
    `id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(32) NOT NULL,
    `payerUserId` VARCHAR(191) NOT NULL,
    `subjectType` VARCHAR(32) NOT NULL,
    `subjectId` VARCHAR(64) NOT NULL,
    `periodIndex` INTEGER NULL,
    `description` VARCHAR(300) NOT NULL,
    `amount` DECIMAL(15, 3) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `method` VARCHAR(20) NULL,
    `referenceCode` VARCHAR(30) NOT NULL,
    `idempotencyKey` VARCHAR(191) NOT NULL,
    `proofImageUrl` VARCHAR(500) NULL,
    `proofAssetId` VARCHAR(191) NULL,
    `walletTxId` VARCHAR(191) NULL,
    `dueAt` DATETIME(3) NULL,
    `meta` JSON NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `confirmedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `platform_charges_referenceCode_key`(`referenceCode`),
    UNIQUE INDEX `platform_charges_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `platform_charges_proofAssetId_key`(`proofAssetId`),
    UNIQUE INDEX `platform_charges_walletTxId_key`(`walletTxId`),
    INDEX `platform_charges_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `platform_charges_payerUserId_status_idx`(`payerUserId`, `status`),
    INDEX `platform_charges_kind_subjectId_idx`(`kind`, `subjectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
