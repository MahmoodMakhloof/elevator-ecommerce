-- COMPLETE-COMMERCE (docs/STORE.md): shipping estimate before payment, wallet
-- pays orders and cabin deposits, traders pay dues in-app, priced-supplier
-- assignment with displayed vs actual margin, cabin delivery confirmation and
-- abandoned-design reminder. Additive only; no backfill.

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `walletPaidAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `shippingEstimate` DECIMAL(19, 4) NULL,
    ADD COLUMN `shippingEstimateDetail` JSON NULL,
    ADD COLUMN `displayedMargin` DECIMAL(19, 4) NULL;

-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `pricedSupplierId` VARCHAR(191) NULL,
    ADD COLUMN `pricedSupplierPrice` DECIMAL(19, 4) NULL;

-- AlterTable
ALTER TABLE `sub_orders` ADD COLUMN `deliveryFeeEstimate` DECIMAL(19, 4) NULL,
    ADD COLUMN `deliveryFeeVariancePct` DECIMAL(9, 2) NULL;

-- AlterTable
ALTER TABLE `cabin_designs` ADD COLUMN `reminderSentAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `cabin_orders` ADD COLUMN `walletPaidAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `customerConfirmedAt` DATETIME(3) NULL,
    ADD COLUMN `disputeOpenedAt` DATETIME(3) NULL,
    ADD COLUMN `disputeReason` TEXT NULL;

-- CreateTable
CREATE TABLE `commission_payments` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `invoiceId` VARCHAR(191) NOT NULL,
    `method` ENUM('BANK_TRANSFER', 'HELD_BALANCE') NOT NULL DEFAULT 'BANK_TRANSFER',
    `status` ENUM('PENDING_REVIEW', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'PENDING_REVIEW',
    `amount` DECIMAL(19, 4) NOT NULL,
    `receiptUrl` VARCHAR(500) NULL,
    `receiptAssetId` VARCHAR(191) NULL,
    `reference` VARCHAR(120) NULL,
    `submittedById` VARCHAR(191) NOT NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `commission_payments_traderId_idx`(`traderId`),
    INDEX `commission_payments_invoiceId_idx`(`invoiceId`),
    INDEX `commission_payments_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `commission_payments` ADD CONSTRAINT `commission_payments_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `commission_invoices`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Settings (admin → system settings; every switch is data, never hard-coded)
INSERT IGNORE INTO `system_settings` (`id`, `key`, `value`, `category`, `label`, `description`, `updatedAt`) VALUES
    ('7d0b5c1e-3f2a-4c55-9a51-0c3c1e2b7a01', 'shipping_estimate_warn_pct', '25', 'shipping', 'Shipping estimate warning (%)', 'Alert admins when a shipment''s final delivery fee differs from the checkout estimate by more than this percent.', CURRENT_TIMESTAMP(3)),
    ('7d0b5c1e-3f2a-4c55-9a51-0c3c1e2b7a02', 'assignment_prefer_priced_supplier', 'true', 'assignment', 'Prefer the priced supplier', 'true = checkout and sub-order assignment try the supplier the customer price was computed on first; false = the older cheapest/most-availability strategies only.', CURRENT_TIMESTAMP(3)),
    ('7d0b5c1e-3f2a-4c55-9a51-0c3c1e2b7a03', 'wallet_checkout_enabled', 'true', 'payment', 'Pay orders from the wallet', 'true = customers may pay store orders and cabin deposits (fully or partly) from their wallet balance.', CURRENT_TIMESTAMP(3)),
    ('7d0b5c1e-3f2a-4c55-9a51-0c3c1e2b7a04', 'cabin_delivery_dispute_days', '3', 'cabin', 'Cabin dispute window (days)', 'Days after the customer confirms receipt before the cabin deposit escrow is released to the factory automatically.', CURRENT_TIMESTAMP(3)),
    ('7d0b5c1e-3f2a-4c55-9a51-0c3c1e2b7a05', 'cabin_design_reminder_hours', '48', 'cabin', 'Abandoned design reminder (hours)', 'A saved cabin design with no order after this many hours gets one reminder. 0 = off.', CURRENT_TIMESTAMP(3));

-- Service category for «اطلب عروض من مصانع» on a cabin design (tender)
INSERT IGNORE INTO `service_categories` (`id`, `slug`, `nameAr`, `nameEn`, `icon`, `group`, `sortOrder`, `updatedAt`) VALUES
    ('3c9f8a52-6d41-5e0b-9c1f-2a7e5b4d8c10', 'cabin-manufacturing', 'تصنيع كابينة مصعد', 'Elevator cabin manufacturing', 'cube-outline', 'ENGINEERING', 20, CURRENT_TIMESTAMP(3));
