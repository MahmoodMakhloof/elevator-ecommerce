-- Add Commission System Enums
-- Note: MySQL doesn't support ALTER TYPE, so we define enums inline in table definitions

-- AlterTable: Add commission fields to TraderProfile
ALTER TABLE `trader_profiles` 
ADD COLUMN `defaultCommissionRate` DOUBLE NOT NULL DEFAULT 2.5,
ADD COLUMN `customCommissionRate` DOUBLE NULL,
ADD COLUMN `commissionBalance` DOUBLE NOT NULL DEFAULT 0;

-- AlterTable: Add commission fields to SubOrder
ALTER TABLE `sub_orders` 
ADD COLUMN `commissionRate` DOUBLE NULL,
ADD COLUMN `commissionAmount` DOUBLE NULL,
ADD COLUMN `commissionAccrued` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable: CommissionRecord
CREATE TABLE `commission_records` (
    `id` VARCHAR(191) NOT NULL,
    `subOrderId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NULL,
    `commissionRate` DOUBLE NOT NULL,
    `baseAmount` DOUBLE NOT NULL,
    `commissionAmount` DOUBLE NOT NULL,
    `status` ENUM('ACCRUED', 'INVOICED', 'PAID', 'WAIVED') NOT NULL DEFAULT 'ACCRUED',
    `invoiceId` VARCHAR(191) NULL,
    `accruedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `invoicedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `commission_records_subOrderId_key`(`subOrderId`),
    INDEX `commission_records_subOrderId_idx`(`subOrderId`),
    INDEX `commission_records_traderId_idx`(`traderId`),
    INDEX `commission_records_orderId_idx`(`orderId`),
    INDEX `commission_records_status_idx`(`status`),
    INDEX `commission_records_accruedAt_idx`(`accruedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: CommissionInvoice
CREATE TABLE `commission_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `invoiceNumber` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `periodStart` DATETIME(3) NOT NULL,
    `periodEnd` DATETIME(3) NOT NULL,
    `totalCommission` DOUBLE NOT NULL,
    `subOrdersSummary` JSON NULL,
    `status` ENUM('DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `issuedAt` DATETIME(3) NULL,
    `dueDate` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `pdfUrl` TEXT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `commission_invoices_invoiceNumber_key`(`invoiceNumber`),
    INDEX `commission_invoices_traderId_idx`(`traderId`),
    INDEX `commission_invoices_status_idx`(`status`),
    INDEX `commission_invoices_periodStart_periodEnd_idx`(`periodStart`, `periodEnd`),
    INDEX `commission_invoices_dueDate_idx`(`dueDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: TraderLedger
CREATE TABLE `trader_ledgers` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `periodStart` DATETIME(3) NOT NULL,
    `periodEnd` DATETIME(3) NOT NULL,
    `periodLabel` VARCHAR(191) NOT NULL,
    `openingBalance` DOUBLE NOT NULL DEFAULT 0,
    `commissionAccrued` DOUBLE NOT NULL DEFAULT 0,
    `commissionPaid` DOUBLE NOT NULL DEFAULT 0,
    `closingBalance` DOUBLE NOT NULL DEFAULT 0,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `trader_ledgers_traderId_periodStart_key`(`traderId`, `periodStart`),
    INDEX `trader_ledgers_traderId_idx`(`traderId`),
    INDEX `trader_ledgers_periodStart_periodEnd_idx`(`periodStart`, `periodEnd`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `commission_invoices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_invoices` ADD CONSTRAINT `commission_invoices_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trader_ledgers` ADD CONSTRAINT `trader_ledgers_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
