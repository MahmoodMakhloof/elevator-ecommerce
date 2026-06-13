-- Deposit escrow: deposits are held by the platform and settled to the
-- manufacturer (deposit - dues) after delivery. Adds new lifecycle states,
-- an audit table for every money movement, and cabin-order escrow fields.

-- AlterEnum: extend DepositStatus with escrow lifecycle states
ALTER TABLE `cabin_orders`
    MODIFY `depositStatus` ENUM(
        'NOT_REQUIRED',
        'PENDING',
        'RECEIPT_SUBMITTED',
        'CONFIRMED',
        'SETTLED',
        'REFUNDED',
        'FORFEITED',
        'WAIVED'
    ) NOT NULL DEFAULT 'NOT_REQUIRED';

-- AlterTable: cabin-order escrow fields
ALTER TABLE `cabin_orders`
    ADD COLUMN `depositReceiptUrl` VARCHAR(191) NULL,
    ADD COLUMN `depositReference` VARCHAR(191) NULL,
    ADD COLUMN `depositReceiptAt` DATETIME(3) NULL,
    ADD COLUMN `depositSettledAt` DATETIME(3) NULL,
    ADD COLUMN `cancelledFromStatus` VARCHAR(191) NULL;

-- CreateTable: escrow money-movement audit trail
CREATE TABLE `deposit_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `cabinOrderId` VARCHAR(191) NOT NULL,
    `type` ENUM('RECEIVED', 'SETTLED', 'REFUNDED', 'FORFEITED') NOT NULL,
    `amount` DOUBLE NOT NULL,
    `duesCollected` DOUBLE NOT NULL DEFAULT 0,
    `reference` VARCHAR(191) NULL,
    `receiptUrl` VARCHAR(191) NULL,
    `performedById` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `deposit_transactions_type_idx`(`type`),
    UNIQUE INDEX `deposit_transactions_cabinOrderId_type_key`(`cabinOrderId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `deposit_transactions`
    ADD CONSTRAINT `deposit_transactions_cabinOrderId_fkey`
    FOREIGN KEY (`cabinOrderId`) REFERENCES `cabin_orders`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;
