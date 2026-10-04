-- AlterTable
ALTER TABLE `sub_orders` ADD COLUMN `deliveryFee` DECIMAL(19, 4) NULL,
    ADD COLUMN `deliveryFeeSetAt` DATETIME(3) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `invoices_subOrderId_invoiceType_key` ON `invoices`(`subOrderId`, `invoiceType`);
