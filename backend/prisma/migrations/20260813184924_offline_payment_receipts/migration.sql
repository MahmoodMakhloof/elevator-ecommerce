-- Retire the card/wallet payment methods: any historical order that used the
-- gateway is relabelled as a bank transfer before the enum values are dropped.
UPDATE `orders` SET `paymentMethod` = 'BANK_TRANSFER' WHERE `paymentMethod` IN ('CARD', 'MOBILE_WALLET');
UPDATE `project_orders` SET `paymentMethod` = 'BANK_TRANSFER' WHERE `paymentMethod` IN ('CARD', 'MOBILE_WALLET');
UPDATE `cabin_orders` SET `paymentMethod` = 'BANK_TRANSFER' WHERE `paymentMethod` IN ('CARD', 'MOBILE_WALLET');

-- AlterTable
ALTER TABLE `cabin_orders` MODIFY `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MANUAL') NULL;

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `paymentReceiptAt` DATETIME(3) NULL,
    ADD COLUMN `paymentReceiptRef` VARCHAR(191) NULL,
    ADD COLUMN `paymentReceiptRejectedReason` TEXT NULL,
    ADD COLUMN `paymentReceiptUrl` VARCHAR(191) NULL,
    MODIFY `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MANUAL') NULL;

-- AlterTable
ALTER TABLE `project_orders` MODIFY `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MANUAL') NULL;
