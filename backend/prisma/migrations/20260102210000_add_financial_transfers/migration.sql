-- Note: MySQL doesn't support CREATE TYPE for enums, they are defined in the table columns

-- CreateTable
CREATE TABLE `financial_transfers` (
    `id` VARCHAR(191) NOT NULL,
    `direction` ENUM('PAYOUT', 'PAYIN') NOT NULL,
    `amount` DOUBLE NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `method` ENUM('BANK_TRANSFER', 'CASH', 'MOBILE_WALLET', 'OTHER') NOT NULL,
    `referenceNote` TEXT NULL,
    `attachmentUrl` TEXT NULL,
    `status` ENUM('PENDING_CONFIRMATION', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    `initiatedBy` ENUM('ADMIN', 'TRADER') NOT NULL,
    `initiatedByUserId` VARCHAR(191) NOT NULL,
    `fromUserId` VARCHAR(191) NOT NULL,
    `toUserId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NULL,
    `confirmedBy` VARCHAR(191) NULL,
    `confirmedAt` DATETIME(3) NULL,
    `rejectedBy` VARCHAR(191) NULL,
    `rejectedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `ledgerEntryId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `financial_transfers_ledgerEntryId_key`(`ledgerEntryId`),
    INDEX `financial_transfers_direction_idx`(`direction`),
    INDEX `financial_transfers_status_idx`(`status`),
    INDEX `financial_transfers_fromUserId_idx`(`fromUserId`),
    INDEX `financial_transfers_toUserId_idx`(`toUserId`),
    INDEX `financial_transfers_traderId_idx`(`traderId`),
    INDEX `financial_transfers_initiatedBy_idx`(`initiatedBy`),
    INDEX `financial_transfers_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `financial_transfer_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `transferId` VARCHAR(191) NOT NULL,
    `invoiceId` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `financial_transfer_invoices_transferId_invoiceId_key`(`transferId`, `invoiceId`),
    INDEX `financial_transfer_invoices_transferId_idx`(`transferId`),
    INDEX `financial_transfer_invoices_invoiceId_idx`(`invoiceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `financial_audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `transferId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `performedBy` VARCHAR(191) NOT NULL,
    `oldStatus` VARCHAR(191) NULL,
    `newStatus` VARCHAR(191) NULL,
    `changes` JSON NULL,
    `notes` TEXT NULL,
    `ipAddress` VARCHAR(191) NULL,
    `userAgent` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `financial_audit_logs_transferId_idx`(`transferId`),
    INDEX `financial_audit_logs_performedBy_idx`(`performedBy`),
    INDEX `financial_audit_logs_action_idx`(`action`),
    INDEX `financial_audit_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `financial_transfers` ADD CONSTRAINT `financial_transfers_fromUserId_fkey` FOREIGN KEY (`fromUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `financial_transfers` ADD CONSTRAINT `financial_transfers_toUserId_fkey` FOREIGN KEY (`toUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `financial_transfers` ADD CONSTRAINT `financial_transfers_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `financial_transfers` ADD CONSTRAINT `financial_transfers_ledgerEntryId_fkey` FOREIGN KEY (`ledgerEntryId`) REFERENCES `ledger_entries`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `financial_transfer_invoices` ADD CONSTRAINT `financial_transfer_invoices_transferId_fkey` FOREIGN KEY (`transferId`) REFERENCES `financial_transfers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `financial_transfer_invoices` ADD CONSTRAINT `financial_transfer_invoices_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `invoices`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `financial_audit_logs` ADD CONSTRAINT `financial_audit_logs_transferId_fkey` FOREIGN KEY (`transferId`) REFERENCES `financial_transfers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `financial_audit_logs` ADD CONSTRAINT `financial_audit_logs_performedBy_fkey` FOREIGN KEY (`performedBy`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

