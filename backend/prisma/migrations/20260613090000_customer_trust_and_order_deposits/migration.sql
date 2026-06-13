-- AlterTable
-- depositStatus shares the DepositStatus enum with cabin_orders, so the column
-- carries the full escrow lifecycle even though regular orders only use a
-- subset (NOT_REQUIRED / PENDING / CONFIRMED / WAIVED). Keeping all values here
-- matches the Prisma schema so `prisma migrate` sees no drift.
ALTER TABLE `orders` ADD COLUMN `depositAmount` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `depositConfirmedAt` DATETIME(3) NULL,
    ADD COLUMN `depositConfirmedBy` VARCHAR(191) NULL,
    ADD COLUMN `depositPercent` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `depositStatus` ENUM('NOT_REQUIRED', 'PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'SETTLED', 'REFUNDED', 'FORFEITED', 'WAIVED') NOT NULL DEFAULT 'NOT_REQUIRED';

-- AlterTable
ALTER TABLE `users` ADD COLUMN `blockedAt` DATETIME(3) NULL,
    ADD COLUMN `failedDeliveries` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `trustStatus` ENUM('NORMAL', 'WARNING', 'BLOCKED') NOT NULL DEFAULT 'NORMAL';

