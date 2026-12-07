-- Buyer journey (v9/buyer-backend). Additive only: new nullable columns, new tables.

-- Store order payment deadline reminders (24 h / 3 h before the unpaid hold expires).
ALTER TABLE `orders` ADD COLUMN `paymentReminder24At` DATETIME(3) NULL,
    ADD COLUMN `paymentReminder3At` DATETIME(3) NULL;

-- Deal question: BOUGHT_ELSEWHERE may name who they bought from.
ALTER TABLE `market_deals` ADD COLUMN `sellerName` VARCHAR(150) NULL;

-- Cabin orders: unpaid-deposit reminders and the finance refund flag after a customer cancel.
ALTER TABLE `cabin_orders` ADD COLUMN `paymentReminder24At` DATETIME(3) NULL,
    ADD COLUMN `paymentReminder3At` DATETIME(3) NULL,
    ADD COLUMN `financeRefundDueAt` DATETIME(3) NULL;

-- Self-declared role at sign-up (unverified).
ALTER TABLE `users` ADD COLUMN `declaredRole` ENUM('TECHNICIAN', 'COMPANY', 'OWNER') NULL;

-- «اطلب فني»: cancel reason; maintenance-contract terms on provider offers.
ALTER TABLE `service_jobs` ADD COLUMN `cancelReason` TEXT NULL;
ALTER TABLE `service_job_offers` ADD COLUMN `monthlyPrice` DECIMAL(15, 3) NULL,
    ADD COLUMN `visitsPerMonth` INTEGER NULL,
    ADD COLUMN `months` INTEGER NULL;

-- Used market «مباع»: optional price and buyer (a revealed contact, or outside Montra).
ALTER TABLE `used_listings` ADD COLUMN `soldPrice` DECIMAL(15, 3) NULL,
    ADD COLUMN `soldRevealId` VARCHAR(191) NULL,
    ADD COLUMN `soldBuyerUserId` VARCHAR(191) NULL,
    ADD COLUMN `soldOutside` BOOLEAN NULL;

-- Wallet withdrawals («سحب الرصيد»).
CREATE TABLE `wallet_withdrawals` (
    `id` VARCHAR(191) NOT NULL,
    `walletId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(19, 4) NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `method` VARCHAR(20) NOT NULL,
    `accountDetails` TEXT NOT NULL,
    `status` ENUM('PENDING', 'PAID', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `reference` VARCHAR(120) NULL,
    `rejectReason` TEXT NULL,
    `processedById` VARCHAR(191) NULL,
    `processedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `wallet_withdrawals_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `wallet_withdrawals_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `wallet_withdrawals_walletId_status_idx`(`walletId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Support tickets: optional reference to the record they are about.
ALTER TABLE `support_tickets` ADD COLUMN `refType` VARCHAR(20) NULL,
    ADD COLUMN `refId` VARCHAR(191) NULL;
CREATE INDEX `support_tickets_refType_refId_idx` ON `support_tickets`(`refType`, `refId`);
