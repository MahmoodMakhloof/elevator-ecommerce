-- Buyer journey (v9/buyer-backend). Additive only: new nullable columns, new tables.

-- Store order payment deadline reminders (24 h / 3 h before the unpaid hold expires).
ALTER TABLE `orders` ADD COLUMN `paymentReminder24At` DATETIME(3) NULL,
    ADD COLUMN `paymentReminder3At` DATETIME(3) NULL;

-- Deal question: BOUGHT_ELSEWHERE may name who they bought from.
ALTER TABLE `market_deals` ADD COLUMN `sellerName` VARCHAR(150) NULL;
