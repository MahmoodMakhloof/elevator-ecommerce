-- CreateEnum
CREATE TABLE IF NOT EXISTS `SubOrderStatus` (
  `value` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`value`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Insert enum values
INSERT INTO `SubOrderStatus` (`value`) VALUES ('PENDING_PAYMENT'), ('CONFIRMED'), ('ASSIGNED'), ('ACCEPTED'), ('REJECTED'), ('CANCELLED')
ON DUPLICATE KEY UPDATE `value` = `value`;

-- Actually, MySQL doesn't use a separate enum table, we'll use ENUM in the column definition
DROP TABLE IF EXISTS `SubOrderStatus`;

-- AlterTable: Add subOrders relation to Order (already handled by foreign key in SubOrder table)

-- CreateTable
CREATE TABLE `sub_orders` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NULL,
    `status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'ASSIGNED', 'ACCEPTED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `total` DOUBLE NOT NULL,
    `internalPrice` DOUBLE NULL,
    `adminMargin` DOUBLE NULL,
    `assignedAt` DATETIME(3) NULL,
    `acceptedAt` DATETIME(3) NULL,
    `rejectedAt` DATETIME(3) NULL,
    `rejectionCount` INTEGER NOT NULL DEFAULT 0,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `sub_orders_orderId_idx`(`orderId`),
    INDEX `sub_orders_traderId_idx`(`traderId`),
    INDEX `sub_orders_status_idx`(`status`),
    INDEX `sub_orders_orderId_status_idx`(`orderId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sub_order_items` (
    `id` VARCHAR(191) NOT NULL,
    `subOrderId` VARCHAR(191) NOT NULL,
    `orderItemId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `sub_order_items_orderItemId_key`(`orderItemId`),
    INDEX `sub_order_items_subOrderId_idx`(`subOrderId`),
    INDEX `sub_order_items_orderItemId_idx`(`orderItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sub_order_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `subOrderId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `supplierScore` DOUBLE NOT NULL DEFAULT 0,
    `attemptOrder` INTEGER NOT NULL DEFAULT 1,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `respondedAt` DATETIME(3) NULL,
    `timeoutAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `sub_order_assignments_subOrderId_idx`(`subOrderId`),
    INDEX `sub_order_assignments_traderId_idx`(`traderId`),
    INDEX `sub_order_assignments_status_idx`(`status`),
    INDEX `sub_order_assignments_timeoutAt_idx`(`timeoutAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sub_orders` ADD CONSTRAINT `sub_orders_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_orders` ADD CONSTRAINT `sub_orders_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_order_items` ADD CONSTRAINT `sub_order_items_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_order_items` ADD CONSTRAINT `sub_order_items_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `order_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_order_assignments` ADD CONSTRAINT `sub_order_assignments_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_order_assignments` ADD CONSTRAINT `sub_order_assignments_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

