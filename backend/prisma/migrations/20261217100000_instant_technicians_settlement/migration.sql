-- Technicians INSTANT PR2 (docs/plans/TECHNICIANS_INSTANT_PLAN.md §8): commission, settlement, disputes. Additive only.
-- AlterTable
ALTER TABLE `service_job_assignments` ADD COLUMN `disputeFrom` VARCHAR(16) NULL;

-- CreateTable
CREATE TABLE `service_job_settlements` (
    `id` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `mode` VARCHAR(16) NOT NULL DEFAULT 'DIRECT_CASH',
    `currency` VARCHAR(3) NOT NULL,
    `gross` DECIMAL(15, 3) NOT NULL,
    `commissionBase` DECIMAL(15, 3) NOT NULL,
    `commissionPercent` DECIMAL(5, 2) NOT NULL,
    `commissionAmount` DECIMAL(15, 3) NOT NULL,
    `netToProvider` DECIMAL(15, 3) NOT NULL,
    `platformChargeId` VARCHAR(36) NULL,
    `walletTxId` VARCHAR(36) NULL,
    `idempotencyKey` VARCHAR(120) NOT NULL,
    `settledAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `service_job_settlements_jobId_key`(`jobId`),
    UNIQUE INDEX `service_job_settlements_platformChargeId_key`(`platformChargeId`),
    UNIQUE INDEX `service_job_settlements_walletTxId_key`(`walletTxId`),
    UNIQUE INDEX `service_job_settlements_idempotencyKey_key`(`idempotencyKey`),
    INDEX `service_job_settlements_providerId_settledAt_idx`(`providerId`, `settledAt`),
    INDEX `service_job_settlements_settledAt_idx`(`settledAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `service_job_settlements` ADD CONSTRAINT `service_job_settlements_jobId_fkey` FOREIGN KEY (`jobId`) REFERENCES `service_jobs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
