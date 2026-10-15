-- Partner applications: the public "join as a supplier / cabin factory" form.
-- Additive only: a new table, and one value appended to notifications.type
-- (appending an ENUM value keeps every existing row valid). Rollback of the
-- application code needs no schema change.

-- AlterTable
ALTER TABLE `notifications` MODIFY `type` ENUM('ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_CANCELLED', 'SUPPORT_TICKET_CREATED', 'SUPPORT_TICKET_UPDATED', 'PRODUCT_LOW_STOCK', 'PAYMENT_RECEIVED', 'SYSTEM_ALERT', 'RETURN_REQUESTED', 'RETURN_STATUS_UPDATED', 'ITEM_REQUEST_SUBMITTED', 'ITEM_REQUEST_REVIEWED', 'LISTING_PRICE_FLAGGED', 'SERVICE_REQUEST_CREATED', 'SERVICE_REQUEST_UPDATED', 'PARTNER_APPLICATION_SUBMITTED') NOT NULL;

-- CreateTable
CREATE TABLE `partner_applications` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NOT NULL,
    `kind` ENUM('SUPPLIER', 'CABIN_FACTORY') NOT NULL,
    `companyName` VARCHAR(191) NOT NULL,
    `contactName` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `governorate` VARCHAR(191) NOT NULL,
    `city` VARCHAR(191) NULL,
    `commercialRecord` VARCHAR(191) NULL,
    `specialties` TEXT NULL,
    `message` TEXT NULL,
    `status` ENUM('NEW', 'CONTACTED', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'NEW',
    `adminNotes` TEXT NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `partner_applications_reference_key`(`reference`),
    INDEX `partner_applications_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `partner_applications_phone_kind_status_idx`(`phone`, `kind`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

