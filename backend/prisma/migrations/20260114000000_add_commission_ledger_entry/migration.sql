-- CreateTable
CREATE TABLE `commission_ledger_entries` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `entryType` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `balanceBefore` DOUBLE NOT NULL,
    `balanceAfter` DOUBLE NOT NULL,
    `commissionRecordId` VARCHAR(191) NULL,
    `invoiceId` VARCHAR(191) NULL,
    `description` VARCHAR(191) NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `commission_ledger_entries_traderId_idx`(`traderId`),
    INDEX `commission_ledger_entries_entryType_idx`(`entryType`),
    INDEX `commission_ledger_entries_createdAt_idx`(`createdAt`),
    INDEX `commission_ledger_entries_commissionRecordId_idx`(`commissionRecordId`),
    INDEX `commission_ledger_entries_invoiceId_idx`(`invoiceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `commission_ledger_entries` ADD CONSTRAINT `commission_ledger_entries_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_ledger_entries` ADD CONSTRAINT `commission_ledger_entries_commissionRecordId_fkey` FOREIGN KEY (`commissionRecordId`) REFERENCES `commission_records`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_ledger_entries` ADD CONSTRAINT `commission_ledger_entries_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `commission_invoices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
