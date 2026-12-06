-- TEAM ACCESS AUDIT (security review 2026-12-06, docs/BUSINESS_ACCOUNT.md).
-- Additive only: one new table; no existing row or column changes.
-- One row per successful non-GET request a delegated member (SALES / ACCOUNTS)
-- made through an owner endpoint opened by @MemberAccess.

-- CreateTable
CREATE TABLE `business_member_actions` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `memberUserId` VARCHAR(191) NOT NULL,
    `ownerUserId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(40) NOT NULL,
    `method` VARCHAR(10) NOT NULL,
    `path` VARCHAR(255) NOT NULL,
    `entityId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `business_member_actions_businessId_createdAt_idx`(`businessId`, `createdAt`),
    INDEX `business_member_actions_memberUserId_createdAt_idx`(`memberUserId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
