-- AlterTable: Add trader payout fields to Payment
ALTER TABLE `payments` 
  ADD COLUMN `receiptImage` VARCHAR(191) NULL,
  ADD COLUMN `confirmedBy` VARCHAR(191) NULL,
  ADD COLUMN `confirmedAt` DATETIME(3) NULL,
  ADD COLUMN `isTraderPayout` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `traderId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `payments_traderId_idx` ON `payments`(`traderId`);
CREATE INDEX `payments_isTraderPayout_idx` ON `payments`(`isTraderPayout`);

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

