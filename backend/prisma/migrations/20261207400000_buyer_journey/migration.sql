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
