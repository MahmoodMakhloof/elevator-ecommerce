-- CreateTable
CREATE TABLE `order_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `supplierScore` DOUBLE NOT NULL DEFAULT 0,
    `attemptOrder` INTEGER NOT NULL DEFAULT 1,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `respondedAt` DATETIME(3) NULL,
    `timeoutAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `order_assignments_orderId_idx`(`orderId`),
    INDEX `order_assignments_supplierId_idx`(`supplierId`),
    INDEX `order_assignments_status_idx`(`status`),
    INDEX `order_assignments_timeoutAt_idx`(`timeoutAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `order_assignments` ADD CONSTRAINT `order_assignments_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_assignments` ADD CONSTRAINT `order_assignments_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_assignments` ADD CONSTRAINT `order_assignments_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
