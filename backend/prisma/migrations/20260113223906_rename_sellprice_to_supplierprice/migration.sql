-- AlterTable: Rename sellPrice to supplierPrice
-- This makes it clearer that this is the price the supplier sells to the platform, not the final customer price

ALTER TABLE `supplier_listings` CHANGE COLUMN `sellPrice` `supplierPrice` DOUBLE NOT NULL;
