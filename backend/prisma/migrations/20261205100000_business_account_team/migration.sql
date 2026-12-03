-- BUSINESS ACCOUNT + TEAM (docs/BUSINESS_ACCOUNT.md, reorg phase 3).
-- One business identity (trader_profiles) carries a capability set
-- (isSupplier + isCabinManufacturer) and a team (business_members).
-- Backfill (idempotent, no row is deleted; only the two capability flags move):
--   1. manufacturer accounts get isCabinManufacturer = true, isSupplier = false
--      (today's behaviour: they never supplied parts);
--   2. every existing business gets exactly one OWNER member = its account user.

-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `isSupplier` BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE `business_members` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `invitedPhone` VARCHAR(20) NULL,
    `role` ENUM('OWNER', 'SALES', 'ACCOUNTS') NOT NULL,
    `status` ENUM('INVITED', 'ACTIVE', 'REMOVED') NOT NULL DEFAULT 'INVITED',
    `invitedById` VARCHAR(191) NULL,
    `invitedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `joinedAt` DATETIME(3) NULL,
    `removedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `business_members_userId_status_idx`(`userId`, `status`),
    INDEX `business_members_invitedPhone_status_idx`(`invitedPhone`, `status`),
    UNIQUE INDEX `business_members_businessId_userId_key`(`businessId`, `userId`),
    UNIQUE INDEX `business_members_businessId_invitedPhone_key`(`businessId`, `invitedPhone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `business_members` ADD CONSTRAINT `business_members_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `business_members` ADD CONSTRAINT `business_members_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `business_members` ADD CONSTRAINT `business_members_invitedById_fkey` FOREIGN KEY (`invitedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill 1: capability set from the account role
UPDATE `trader_profiles` tp
JOIN `users` u ON u.`id` = tp.`userId`
SET tp.`isCabinManufacturer` = true, tp.`isSupplier` = false
WHERE u.`role` = 'CABIN_MANUFACTURER';

-- Backfill 2: one OWNER per business (skips businesses that already have one)
INSERT INTO `business_members`
  (`id`, `businessId`, `userId`, `role`, `status`, `invitedAt`, `joinedAt`, `createdAt`, `updatedAt`)
SELECT UUID(), tp.`id`, tp.`userId`, 'OWNER', 'ACTIVE', NOW(3), NOW(3), NOW(3), NOW(3)
FROM `trader_profiles` tp
WHERE NOT EXISTS (
  SELECT 1 FROM `business_members` m WHERE m.`businessId` = tp.`id` AND m.`role` = 'OWNER'
);
