-- CreateTable
CREATE TABLE `return_requests` (
    `id` VARCHAR(191) NOT NULL,
    `returnNumber` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `returnType` ENUM('EXCHANGE', 'REFUND_ONLY') NOT NULL DEFAULT 'EXCHANGE',
    `status` ENUM('REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'REQUESTED',
    `reason` TEXT NOT NULL,
    `isShippingError` BOOLEAN NOT NULL DEFAULT false,
    `notes` TEXT NULL,
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedAt` DATETIME(3) NULL,
    `approvedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `exchangeOrderId` VARCHAR(191) NULL,

    UNIQUE INDEX `return_requests_returnNumber_key`(`returnNumber`),
    INDEX `return_requests_orderId_idx`(`orderId`),
    INDEX `return_requests_traderId_idx`(`traderId`),
    INDEX `return_requests_userId_idx`(`userId`),
    INDEX `return_requests_status_idx`(`status`),
    INDEX `return_requests_returnNumber_idx`(`returnNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `return_request_items` (
    `id` VARCHAR(191) NOT NULL,
    `returnRequestId` VARCHAR(191) NOT NULL,
    `orderItemId` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `reason` TEXT NULL,
    `exchangeItemId` VARCHAR(191) NULL,
    `exchangeQuantity` INTEGER NULL,

    INDEX `return_request_items_returnRequestId_idx`(`returnRequestId`),
    INDEX `return_request_items_orderItemId_idx`(`orderItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `return_requests` ADD CONSTRAINT `return_requests_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_requests` ADD CONSTRAINT `return_requests_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_requests` ADD CONSTRAINT `return_requests_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_requests` ADD CONSTRAINT `return_requests_exchangeOrderId_fkey` FOREIGN KEY (`exchangeOrderId`) REFERENCES `orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_request_items` ADD CONSTRAINT `return_request_items_returnRequestId_fkey` FOREIGN KEY (`returnRequestId`) REFERENCES `return_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_request_items` ADD CONSTRAINT `return_request_items_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `order_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_request_items` ADD CONSTRAINT `return_request_items_exchangeItemId_fkey` FOREIGN KEY (`exchangeItemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
