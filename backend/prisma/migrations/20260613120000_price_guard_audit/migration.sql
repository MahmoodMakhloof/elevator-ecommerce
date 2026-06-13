-- AlterTable
ALTER TABLE `notifications` MODIFY `type` ENUM('ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_CANCELLED', 'SUPPORT_TICKET_CREATED', 'SUPPORT_TICKET_UPDATED', 'PRODUCT_LOW_STOCK', 'PAYMENT_RECEIVED', 'SYSTEM_ALERT', 'RETURN_REQUESTED', 'RETURN_STATUS_UPDATED', 'ITEM_REQUEST_SUBMITTED', 'ITEM_REQUEST_REVIEWED', 'LISTING_PRICE_FLAGGED') NOT NULL;

-- AlterTable
ALTER TABLE `supplier_listings` MODIFY `status` ENUM('ACTIVE', 'INACTIVE', 'PENDING_REVIEW') NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE `listing_price_history` (
    `id` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NULL,
    `itemId` VARCHAR(191) NOT NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `changedById` VARCHAR(191) NOT NULL,
    `source` VARCHAR(191) NOT NULL DEFAULT 'MANUAL',
    `oldPrice` DOUBLE NULL,
    `newPrice` DOUBLE NOT NULL,
    `deviationPct` DOUBLE NULL,
    `verdict` VARCHAR(191) NOT NULL DEFAULT 'OK',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `listing_price_history_listingId_idx`(`listingId`),
    INDEX `listing_price_history_itemId_idx`(`itemId`),
    INDEX `listing_price_history_supplierId_idx`(`supplierId`),
    INDEX `listing_price_history_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `listing_price_history` ADD CONSTRAINT `listing_price_history_listingId_fkey` FOREIGN KEY (`listingId`) REFERENCES `supplier_listings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

