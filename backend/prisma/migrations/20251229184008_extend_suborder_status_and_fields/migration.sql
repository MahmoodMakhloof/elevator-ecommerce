-- AlterTable: Extend SubOrderStatus enum
ALTER TABLE `sub_orders` MODIFY `status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'ASSIGNED', 'ACCEPTED', 'SHIPPED', 'DELIVERED', 'CASH_RECEIVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING_PAYMENT';

-- AlterTable: Add timestamp fields to SubOrder
ALTER TABLE `sub_orders` ADD COLUMN `shippedAt` DATETIME(3) NULL,
    ADD COLUMN `deliveredAt` DATETIME(3) NULL,
    ADD COLUMN `cashReceivedAt` DATETIME(3) NULL;

-- AlterTable: Make orderId optional and add subOrderId to Invoice
ALTER TABLE `invoices` MODIFY `orderId` VARCHAR(191) NULL,
    ADD COLUMN `subOrderId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `invoices_subOrderId_idx` ON `invoices`(`subOrderId`);

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

