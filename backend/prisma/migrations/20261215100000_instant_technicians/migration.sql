-- AlterTable
ALTER TABLE `service_provider_profiles` ADD COLUMN `baseLatitude` DOUBLE NULL,
    ADD COLUMN `baseLongitude` DOUBLE NULL;

-- AlterTable
ALTER TABLE `service_jobs` ADD COLUMN `addressLine` VARCHAR(300) NULL,
    ADD COLUMN `latitude` DOUBLE NULL,
    ADD COLUMN `longitude` DOUBLE NULL,
    ADD COLUMN `mode` VARCHAR(10) NOT NULL DEFAULT 'OFFERS';

-- AlterTable
ALTER TABLE `service_job_dispatches` ADD COLUMN `acceptedAt` DATETIME(3) NULL,
    ADD COLUMN `distanceKm` DOUBLE NULL,
    ADD COLUMN `offerExpiresAt` DATETIME(3) NULL,
    ADD COLUMN `wave` INTEGER NULL;

-- CreateTable
CREATE TABLE `service_job_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NULL,
    `state` VARCHAR(16) NOT NULL DEFAULT 'DISPATCHING',
    `paymentMode` VARCHAR(16) NOT NULL DEFAULT 'DIRECT_CASH',
    `commissionPercent` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(3) NOT NULL,
    `currencyDecimals` INTEGER NOT NULL DEFAULT 2,
    `wave` INTEGER NOT NULL DEFAULT 0,
    `nextWaveAt` DATETIME(3) NULL,
    `etaMinutes` INTEGER NULL,
    `acceptedAt` DATETIME(3) NULL,
    `enRouteAt` DATETIME(3) NULL,
    `arrivalClaimedAt` DATETIME(3) NULL,
    `arrivedAt` DATETIME(3) NULL,
    `reportedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `settleAfter` DATETIME(3) NULL,
    `settledAt` DATETIME(3) NULL,
    `fellBackAt` DATETIME(3) NULL,
    `arrivedBy` VARCHAR(10) NULL,
    `paidConfirmedBy` VARCHAR(10) NULL,
    `cancelledBy` VARCHAR(10) NULL,
    `cancelReason` VARCHAR(500) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `disputedAt` DATETIME(3) NULL,
    `disputedBy` VARCHAR(10) NULL,
    `disputeReason` VARCHAR(1000) NULL,
    `disputeResolution` JSON NULL,
    `noShowNudgedAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_job_assignments_jobId_key`(`jobId`),
    INDEX `service_job_assignments_state_nextWaveAt_idx`(`state`, `nextWaveAt`),
    INDEX `service_job_assignments_providerId_state_idx`(`providerId`, `state`),
    INDEX `service_job_assignments_state_settleAfter_idx`(`state`, `settleAfter`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_job_reports` (
    `id` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `findings` TEXT NOT NULL,
    `workDone` TEXT NULL,
    `recommendations` TEXT NULL,
    `photos` JSON NULL,
    `parts` JSON NULL,
    `partsTotal` DECIMAL(15, 3) NOT NULL DEFAULT 0,
    `labour` DECIMAL(15, 3) NOT NULL DEFAULT 0,
    `visitFee` DECIMAL(15, 3) NOT NULL DEFAULT 0,
    `total` DECIMAL(15, 3) NOT NULL DEFAULT 0,
    `currency` VARCHAR(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_job_reports_jobId_key`(`jobId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_job_payments` (
    `id` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NOT NULL,
    `mode` VARCHAR(16) NOT NULL DEFAULT 'DIRECT_CASH',
    `method` VARCHAR(20) NULL,
    `amountReported` DECIMAL(15, 3) NOT NULL,
    `amountConfirmed` DECIMAL(15, 3) NULL,
    `currency` VARCHAR(3) NOT NULL,
    `confirmedBy` VARCHAR(10) NULL,
    `confirmedAt` DATETIME(3) NULL,
    `mismatch` BOOLEAN NOT NULL DEFAULT false,
    `platformChargeId` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_job_payments_jobId_key`(`jobId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `service_job_dispatches_providerId_offerExpiresAt_idx` ON `service_job_dispatches`(`providerId`, `offerExpiresAt`);

-- AddForeignKey
ALTER TABLE `service_job_assignments` ADD CONSTRAINT `service_job_assignments_jobId_fkey` FOREIGN KEY (`jobId`) REFERENCES `service_jobs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `service_job_assignments` ADD CONSTRAINT `service_job_assignments_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `service_job_reports` ADD CONSTRAINT `service_job_reports_jobId_fkey` FOREIGN KEY (`jobId`) REFERENCES `service_jobs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `service_job_payments` ADD CONSTRAINT `service_job_payments_jobId_fkey` FOREIGN KEY (`jobId`) REFERENCES `service_jobs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
