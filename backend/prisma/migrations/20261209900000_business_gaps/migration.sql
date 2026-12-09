-- Business gaps: pilot waitlist, deal-confirmation reward, approvals queue assignments. Additive only.

-- AlterTable (superset of every value; REFERRAL_REWARD comes from 20261209500000_referral)
ALTER TABLE `wallet_transactions` MODIFY `reason` ENUM('CASHBACK', 'COMPENSATION', 'REFUND', 'TOPUP', 'PENALTY_FAILED_DELIVERY', 'DEPOSIT_FORFEIT', 'ADJUSTMENT', 'REFERRAL_REWARD', 'DEAL_CONFIRM_REWARD') NOT NULL;

-- CreateTable
CREATE TABLE `pilot_waitlist_leads` (
    `id` VARCHAR(191) NOT NULL,
    `countryCode` CHAR(2) NOT NULL,
    `regionId` VARCHAR(191) NULL,
    `city` VARCHAR(100) NULL,
    `phone` VARCHAR(20) NOT NULL,
    `name` VARCHAR(120) NULL,
    `section` VARCHAR(20) NULL,
    `note` VARCHAR(500) NULL,
    `userId` VARCHAR(191) NULL,
    `locale` VARCHAR(5) NOT NULL DEFAULT 'ar',
    `contactedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pilot_waitlist_leads_countryCode_createdAt_idx`(`countryCode`, `createdAt`),
    UNIQUE INDEX `pilot_waitlist_leads_phone_countryCode_key`(`phone`, `countryCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `deal_confirm_rewards` (
    `id` VARCHAR(191) NOT NULL,
    `dealId` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NULL,
    `countryCode` CHAR(2) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'PENDING',
    `reason` VARCHAR(40) NULL,
    `amount` DECIMAL(15, 3) NULL,
    `currency` VARCHAR(3) NULL,
    `walletTxId` VARCHAR(191) NULL,
    `paidAt` DATETIME(3) NULL,
    `disputedAt` DATETIME(3) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `deal_confirm_rewards_dealId_key`(`dealId`),
    UNIQUE INDEX `deal_confirm_rewards_requestId_key`(`requestId`),
    INDEX `deal_confirm_rewards_userId_status_paidAt_idx`(`userId`, `status`, `paidAt`),
    INDEX `deal_confirm_rewards_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `approval_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `source` VARCHAR(40) NOT NULL,
    `itemId` VARCHAR(64) NOT NULL,
    `adminId` VARCHAR(191) NOT NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `approval_assignments_adminId_idx`(`adminId`),
    UNIQUE INDEX `approval_assignments_source_itemId_key`(`source`, `itemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
