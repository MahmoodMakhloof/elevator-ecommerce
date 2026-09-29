-- Maintenance subscriptions: monthly contracts born from an accepted MAINTENANCE_CONTRACT
-- service request, with their monthly invoices (offline receipts) and visit schedule.

-- CreateTable
CREATE TABLE `maintenance_subscriptions` (
    `id` VARCHAR(191) NOT NULL,
    `referenceCode` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `serviceRequestId` VARCHAR(191) NOT NULL,
    `quoteId` VARCHAR(191) NOT NULL,
    `monthlyPrice` DECIMAL(19, 4) NOT NULL,
    `contractTotal` DECIMAL(19, 4) NOT NULL,
    `upfrontPaid` DECIMAL(19, 4) NOT NULL,
    `contractMonths` INTEGER NOT NULL,
    `visitsPerMonth` INTEGER NOT NULL,
    `startDate` DATETIME(3) NOT NULL,
    `endDate` DATETIME(3) NOT NULL,
    `nextPeriodIndex` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('ACTIVE', 'PAUSED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `autoRenew` BOOLEAN NOT NULL DEFAULT false,
    `renewalReminderSentAt` DATETIME(3) NULL,
    `governorate` VARCHAR(191) NOT NULL,
    `city` VARCHAR(191) NOT NULL,
    `street` VARCHAR(191) NOT NULL,
    `landmark` VARCHAR(191) NULL,
    `contactName` VARCHAR(191) NOT NULL,
    `contactPhone` VARCHAR(191) NOT NULL,
    `pausedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `maintenance_subscriptions_referenceCode_key`(`referenceCode`),
    UNIQUE INDEX `maintenance_subscriptions_serviceRequestId_key`(`serviceRequestId`),
    INDEX `maintenance_subscriptions_customerId_idx`(`customerId`),
    INDEX `maintenance_subscriptions_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `maintenance_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `subscriptionId` VARCHAR(191) NOT NULL,
    `periodIndex` INTEGER NOT NULL,
    `periodStart` DATETIME(3) NOT NULL,
    `periodEnd` DATETIME(3) NOT NULL,
    `amount` DECIMAL(19, 4) NOT NULL,
    `creditApplied` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `amountDue` DECIMAL(19, 4) NOT NULL,
    `dueDate` DATETIME(3) NOT NULL,
    `status` ENUM('UNPAID', 'RECEIPT_SUBMITTED', 'PAID', 'VOID') NOT NULL DEFAULT 'UNPAID',
    `receiptUrl` VARCHAR(500) NULL,
    `receiptReference` VARCHAR(191) NULL,
    `receiptAt` DATETIME(3) NULL,
    `receiptRejectedReason` TEXT NULL,
    `paidAt` DATETIME(3) NULL,
    `paidConfirmedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `maintenance_invoices_status_idx`(`status`),
    UNIQUE INDEX `maintenance_invoices_subscriptionId_periodIndex_key`(`subscriptionId`, `periodIndex`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `maintenance_visits` (
    `id` VARCHAR(191) NOT NULL,
    `subscriptionId` VARCHAR(191) NOT NULL,
    `periodIndex` INTEGER NULL,
    `seq` INTEGER NULL,
    `scheduledFor` DATETIME(3) NOT NULL,
    `status` ENUM('SCHEDULED', 'DONE', 'MISSED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    `technicianName` VARCHAR(191) NULL,
    `report` TEXT NULL,
    `photoUrls` JSON NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `maintenance_visits_scheduledFor_idx`(`scheduledFor`),
    UNIQUE INDEX `maintenance_visits_subscriptionId_periodIndex_seq_key`(`subscriptionId`, `periodIndex`, `seq`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `maintenance_subscriptions` ADD CONSTRAINT `maintenance_subscriptions_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_subscriptions` ADD CONSTRAINT `maintenance_subscriptions_serviceRequestId_fkey` FOREIGN KEY (`serviceRequestId`) REFERENCES `service_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_invoices` ADD CONSTRAINT `maintenance_invoices_subscriptionId_fkey` FOREIGN KEY (`subscriptionId`) REFERENCES `maintenance_subscriptions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_visits` ADD CONSTRAINT `maintenance_visits_subscriptionId_fkey` FOREIGN KEY (`subscriptionId`) REFERENCES `maintenance_subscriptions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

