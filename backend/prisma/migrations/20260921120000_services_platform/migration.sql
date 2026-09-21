-- AlterTable
ALTER TABLE `notifications` MODIFY `type` ENUM('ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_CANCELLED', 'SUPPORT_TICKET_CREATED', 'SUPPORT_TICKET_UPDATED', 'PRODUCT_LOW_STOCK', 'PAYMENT_RECEIVED', 'SYSTEM_ALERT', 'RETURN_REQUESTED', 'RETURN_STATUS_UPDATED', 'ITEM_REQUEST_SUBMITTED', 'ITEM_REQUEST_REVIEWED', 'LISTING_PRICE_FLAGGED', 'SERVICE_REQUEST_CREATED', 'SERVICE_REQUEST_UPDATED') NOT NULL;

-- CreateTable
CREATE TABLE `service_requests` (
    `id` VARCHAR(191) NOT NULL,
    `referenceCode` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `type` ENUM('NEW_INSTALLATION', 'REPAIR', 'MAINTENANCE_CONTRACT', 'MODERNIZATION') NOT NULL,
    `status` ENUM('PENDING_PAYMENT', 'RECEIPT_SUBMITTED', 'PAID', 'SCHEDULED', 'INSPECTED', 'QUOTED', 'ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `buildingType` VARCHAR(191) NOT NULL,
    `floors` INTEGER NOT NULL,
    `stops` INTEGER NULL,
    `capacityKg` INTEGER NULL,
    `doorType` VARCHAR(191) NULL,
    `existingBrand` VARCHAR(191) NULL,
    `problemDescription` TEXT NULL,
    `photoUrls` JSON NULL,
    `governorate` VARCHAR(191) NOT NULL,
    `city` VARCHAR(191) NOT NULL,
    `street` VARCHAR(191) NOT NULL,
    `landmark` VARCHAR(191) NULL,
    `mapUrl` VARCHAR(500) NULL,
    `contactName` VARCHAR(191) NOT NULL,
    `contactPhone` VARCHAR(191) NOT NULL,
    `altPhone` VARCHAR(191) NULL,
    `whatsapp` VARCHAR(191) NULL,
    `preferredDate` DATETIME(3) NULL,
    `preferredSlot` VARCHAR(191) NULL,
    `inspectionFee` DECIMAL(19, 4) NOT NULL,
    `receiptUrl` VARCHAR(500) NULL,
    `receiptReference` VARCHAR(191) NULL,
    `receiptAt` DATETIME(3) NULL,
    `receiptRejectedReason` TEXT NULL,
    `paidAt` DATETIME(3) NULL,
    `paidConfirmedById` VARCHAR(191) NULL,
    `scheduledAt` DATETIME(3) NULL,
    `engineerName` VARCHAR(191) NULL,
    `engineerPhone` VARCHAR(191) NULL,
    `reportFindings` TEXT NULL,
    `reportAttachmentUrls` JSON NULL,
    `inspectedAt` DATETIME(3) NULL,
    `depositStatus` ENUM('NOT_DUE', 'PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED') NOT NULL DEFAULT 'NOT_DUE',
    `depositAmount` DECIMAL(19, 4) NULL,
    `depositReceiptUrl` VARCHAR(500) NULL,
    `depositReference` VARCHAR(191) NULL,
    `depositReceiptAt` DATETIME(3) NULL,
    `depositRejectedReason` TEXT NULL,
    `depositConfirmedAt` DATETIME(3) NULL,
    `depositConfirmedById` VARCHAR(191) NULL,
    `cancelReason` TEXT NULL,
    `cancelledAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_requests_referenceCode_key`(`referenceCode`),
    INDEX `service_requests_customerId_idx`(`customerId`),
    INDEX `service_requests_status_idx`(`status`),
    INDEX `service_requests_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_quotes` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `lines` JSON NOT NULL,
    `subtotal` DECIMAL(19, 4) NOT NULL,
    `inspectionCredit` DECIMAL(19, 4) NOT NULL,
    `total` DECIMAL(19, 4) NOT NULL,
    `depositPercent` DECIMAL(5, 2) NOT NULL,
    `depositAmount` DECIMAL(19, 4) NOT NULL,
    `validUntil` DATETIME(3) NOT NULL,
    `notes` TEXT NULL,
    `contractMonths` INTEGER NULL,
    `visitsPerMonth` INTEGER NULL,
    `acceptedAt` DATETIME(3) NULL,
    `declinedAt` DATETIME(3) NULL,
    `declineReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_quotes_requestId_key`(`requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `service_requests` ADD CONSTRAINT `service_requests_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `service_quotes` ADD CONSTRAINT `service_quotes_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `service_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

