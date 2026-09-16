-- Preserve historical payment methods; the retired gateway is no longer callable.
-- AlterTable
ALTER TABLE `cabin_orders` MODIFY `paymentMethod` ENUM('CARD', 'MOBILE_WALLET', 'CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MANUAL') NULL;

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `paymentReceiptAt` DATETIME(3) NULL,
    ADD COLUMN `paymentReceiptRef` VARCHAR(191) NULL,
    ADD COLUMN `paymentReceiptRejectedReason` TEXT NULL,
    ADD COLUMN `paymentReceiptUrl` VARCHAR(191) NULL,
    MODIFY `paymentMethod` ENUM('CARD', 'MOBILE_WALLET', 'CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MANUAL') NULL;

-- AlterTable
ALTER TABLE `project_orders` MODIFY `paymentMethod` ENUM('CARD', 'MOBILE_WALLET', 'CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MANUAL') NULL;
