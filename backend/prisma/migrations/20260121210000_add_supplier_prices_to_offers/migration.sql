-- AlterTable
ALTER TABLE `supplier_offers` ADD COLUMN `supplierTotalPrice` DOUBLE NULL AFTER `totalPrice`;

-- AlterTable
ALTER TABLE `supplier_offer_items` ADD COLUMN `supplierUnitPrice` DOUBLE NULL AFTER `unitPrice`,
    ADD COLUMN `supplierTotalPrice` DOUBLE NULL AFTER `totalPrice`;
