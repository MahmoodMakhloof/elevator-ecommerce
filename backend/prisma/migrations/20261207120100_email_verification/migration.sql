-- EMAIL VERIFICATION (security audit 2026-12-07: pre-account takeover).
-- Additive: one nullable column on users, one new table.
-- Backfill: every existing account with an email counts as verified from its
-- creation date, so nobody is locked out of linking a phone by this change.

-- AlterTable
ALTER TABLE `users` ADD COLUMN `emailVerifiedAt` DATETIME(3) NULL;

-- Backfill (data only; no schema effect)
UPDATE `users` SET `emailVerifiedAt` = `createdAt` WHERE `email` IS NOT NULL AND `emailVerifiedAt` IS NULL;

-- CreateTable
CREATE TABLE `email_verification_codes` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `emailHash` CHAR(64) NOT NULL,
    `codeHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `email_verification_codes_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
