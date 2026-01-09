-- Migration: add from/to, subOrder, financialTransfer to payments and ledger entries

-- Payments table adjustments
ALTER TABLE `payments`
  MODIFY `orderId` VARCHAR(191) NULL,
  MODIFY `userId` VARCHAR(191) NULL,
  MODIFY `paymentType` VARCHAR(191) NOT NULL DEFAULT 'CUSTOMER_ORDER_PLATFORM';

-- Add new columns (temporarily nullable for backfill)
ALTER TABLE `payments`
  ADD COLUMN `fromUserId` VARCHAR(191) NULL,
  ADD COLUMN `toUserId` VARCHAR(191) NULL,
  ADD COLUMN `subOrderId` VARCHAR(191) NULL,
  ADD COLUMN `financialTransferId` VARCHAR(191) NULL;

-- Backfill fromUserId using legacy userId
UPDATE `payments` SET `fromUserId` = `userId` WHERE `fromUserId` IS NULL;

-- Enforce NOT NULL on fromUserId
ALTER TABLE `payments`
  MODIFY `fromUserId` VARCHAR(191) NOT NULL;

-- Add indexes
CREATE INDEX `payments_fromUserId_idx` ON `payments`(`fromUserId`);
CREATE INDEX `payments_toUserId_idx` ON `payments`(`toUserId`);
CREATE INDEX `payments_subOrderId_idx` ON `payments`(`subOrderId`);
CREATE INDEX `payments_financialTransferId_idx` ON `payments`(`financialTransferId`);

-- Add foreign keys
ALTER TABLE `payments`
  ADD CONSTRAINT `payments_fromUserId_fkey` FOREIGN KEY (`fromUserId`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `payments_toUserId_fkey` FOREIGN KEY (`toUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `payments_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `payments_financialTransferId_fkey` FOREIGN KEY (`financialTransferId`) REFERENCES `financial_transfers`(`id`) ON DELETE SET NULL;

-- Ledger entries adjustments
ALTER TABLE `ledger_entries`
  ADD COLUMN `fromUserId` VARCHAR(191) NULL,
  ADD COLUMN `toUserId` VARCHAR(191) NULL,
  ADD COLUMN `subOrderId` VARCHAR(191) NULL;

CREATE INDEX `ledger_entries_fromUserId_idx` ON `ledger_entries`(`fromUserId`);
CREATE INDEX `ledger_entries_toUserId_idx` ON `ledger_entries`(`toUserId`);
CREATE INDEX `ledger_entries_subOrderId_idx` ON `ledger_entries`(`subOrderId`);

ALTER TABLE `ledger_entries`
  ADD CONSTRAINT `ledger_entries_fromUserId_fkey` FOREIGN KEY (`fromUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `ledger_entries_toUserId_fkey` FOREIGN KEY (`toUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `ledger_entries_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE SET NULL;

