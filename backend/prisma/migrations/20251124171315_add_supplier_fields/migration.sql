-- AlterTable
ALTER TABLE `supplier_listings` ADD COLUMN `reliabilityScore` INTEGER NOT NULL DEFAULT 80,
    ADD COLUMN `returnRate` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `supplierScore` DOUBLE NOT NULL DEFAULT 0;
