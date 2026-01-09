-- AlterTable
ALTER TABLE `ledger_entries` ADD COLUMN `financialTransferId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `financial_transfers` DROP COLUMN `ledgerEntryId`;

-- AddForeignKey
ALTER TABLE `ledger_entries` ADD CONSTRAINT `ledger_entries_financialTransferId_fkey` FOREIGN KEY (`financialTransferId`) REFERENCES `financial_transfers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX `ledger_entries_financialTransferId_idx` ON `ledger_entries`(`financialTransferId`);




