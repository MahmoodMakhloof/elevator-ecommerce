-- Quote requests: a cart with an item no supplier prices goes to Montra as a
-- quote request; the team prices it and Montra fulfils it.
-- Additive only: two new tables, and two values appended to notifications.type
-- (appending ENUM values keeps every existing row valid). Rolling the
-- application back needs no schema change.

-- AlterTable
ALTER TABLE `notifications` MODIFY `type` ENUM('ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_CANCELLED', 'SUPPORT_TICKET_CREATED', 'SUPPORT_TICKET_UPDATED', 'PRODUCT_LOW_STOCK', 'PAYMENT_RECEIVED', 'SYSTEM_ALERT', 'RETURN_REQUESTED', 'RETURN_STATUS_UPDATED', 'ITEM_REQUEST_SUBMITTED', 'ITEM_REQUEST_REVIEWED', 'LISTING_PRICE_FLAGGED', 'SERVICE_REQUEST_CREATED', 'SERVICE_REQUEST_UPDATED', 'PARTNER_APPLICATION_SUBMITTED', 'QUOTE_REQUEST_SUBMITTED', 'QUOTE_REQUEST_ANSWERED') NOT NULL;

-- CreateTable
CREATE TABLE `quote_requests` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NOT NULL,
    `accessTokenHash` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `contactName` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `governorate` VARCHAR(191) NOT NULL,
    `city` VARCHAR(191) NULL,
    `address` TEXT NOT NULL,
    `locationUrl` VARCHAR(500) NULL,
    `notes` TEXT NULL,
    `paymentPreference` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET') NOT NULL,
    `status` ENUM('NEW', 'QUOTED', 'ACCEPTED', 'DECLINED', 'PREPARING', 'SHIPPED', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'NEW',
    `shippingFee` DECIMAL(12, 2) NULL,
    `deliveryDays` INTEGER NULL,
    `validUntil` DATETIME(3) NULL,
    `customerNote` TEXT NULL,
    `adminNotes` TEXT NULL,
    `quotedAt` DATETIME(3) NULL,
    `quotedById` VARCHAR(191) NULL,
    `respondedAt` DATETIME(3) NULL,
    `declineReason` TEXT NULL,
    `paidAt` DATETIME(3) NULL,
    `cancelReason` TEXT NULL,
    `statusChangedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `quote_requests_reference_key`(`reference`),
    UNIQUE INDEX `quote_requests_accessTokenHash_key`(`accessTokenHash`),
    INDEX `quote_requests_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `quote_requests_phone_idx`(`phone`),
    INDEX `quote_requests_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `quote_request_items` (
    `id` VARCHAR(191) NOT NULL,
    `quoteRequestId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NULL,
    `itemName` VARCHAR(191) NOT NULL,
    `itemNameAr` VARCHAR(191) NULL,
    `images` JSON NULL,
    `quantity` INTEGER NOT NULL,
    `unitCost` DECIMAL(12, 2) NULL,
    `unitPrice` DECIMAL(12, 2) NULL,
    `sourceNote` TEXT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `quote_request_items_quoteRequestId_idx`(`quoteRequestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `quote_request_items` ADD CONSTRAINT `quote_request_items_quoteRequestId_fkey` FOREIGN KEY (`quoteRequestId`) REFERENCES `quote_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

