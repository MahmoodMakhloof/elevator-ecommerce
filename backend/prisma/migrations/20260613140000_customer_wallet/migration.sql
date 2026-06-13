-- AlterTable: add FINANCE to the users role enum
ALTER TABLE `users` MODIFY `role` ENUM('ADMIN', 'TRADER', 'CUSTOMER', 'CABIN_MANUFACTURER', 'FINANCE') NOT NULL DEFAULT 'CUSTOMER';

-- CreateTable
CREATE TABLE `customer_wallets` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `balance` DOUBLE NOT NULL DEFAULT 0,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `customer_wallets_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wallet_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `walletId` VARCHAR(191) NOT NULL,
    `type` ENUM('CREDIT', 'DEBIT') NOT NULL,
    `reason` ENUM('CASHBACK', 'COMPENSATION', 'REFUND', 'TOPUP', 'PENALTY_FAILED_DELIVERY', 'DEPOSIT_FORFEIT', 'ADJUSTMENT') NOT NULL,
    `amount` DOUBLE NOT NULL,
    `balanceBefore` DOUBLE NOT NULL,
    `balanceAfter` DOUBLE NOT NULL,
    `reference` VARCHAR(191) NULL,
    `topupId` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wallet_transactions_topupId_key`(`topupId`),
    INDEX `wallet_transactions_walletId_createdAt_idx`(`walletId`, `createdAt`),
    INDEX `wallet_transactions_reason_idx`(`reason`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wallet_topups` (
    `id` VARCHAR(191) NOT NULL,
    `walletId` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `method` ENUM('BANK_TRANSFER', 'INSTAPAY') NOT NULL DEFAULT 'BANK_TRANSFER',
    `referenceCode` VARCHAR(191) NOT NULL,
    `proofImageUrl` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wallet_topups_referenceCode_key`(`referenceCode`),
    INDEX `wallet_topups_status_idx`(`status`),
    INDEX `wallet_topups_walletId_idx`(`walletId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `customer_wallets` ADD CONSTRAINT `customer_wallets_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wallet_transactions` ADD CONSTRAINT `wallet_transactions_walletId_fkey` FOREIGN KEY (`walletId`) REFERENCES `customer_wallets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wallet_topups` ADD CONSTRAINT `wallet_topups_walletId_fkey` FOREIGN KEY (`walletId`) REFERENCES `customer_wallets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
