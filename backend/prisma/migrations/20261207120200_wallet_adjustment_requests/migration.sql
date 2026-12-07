-- WALLET FOUR-EYES (security audit 2026-12-07). Additive only: one new table.
-- Manual wallet credits/debits above the approval threshold wait here for a
-- second staff approver; nothing existing changes.

-- CreateTable
CREATE TABLE `wallet_adjustment_requests` (
    `id` VARCHAR(191) NOT NULL,
    `targetUserId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(10) NOT NULL,
    `reason` VARCHAR(40) NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `note` VARCHAR(1000) NOT NULL,
    `reference` VARCHAR(191) NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `status` VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decisionNote` VARCHAR(1000) NULL,
    `transactionId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `wallet_adjustment_requests_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `wallet_adjustment_requests_targetUserId_createdAt_idx`(`targetUserId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
