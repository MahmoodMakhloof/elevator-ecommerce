-- Seller/ops audit (v9/seller-backend). Additive only: new nullable columns.

-- Open market: optional reason when a trader declines a request.
ALTER TABLE `part_request_dispatches` ADD COLUMN `declineReason` VARCHAR(20) NULL,
    ADD COLUMN `declineNote` VARCHAR(500) NULL;

-- Open market: the trader's own deal report 48 h after a contact reveal.
ALTER TABLE `part_offer_contact_reveals` ADD COLUMN `traderAskedAt` DATETIME(3) NULL,
    ADD COLUMN `traderOutcome` VARCHAR(16) NULL,
    ADD COLUMN `traderAmount` DECIMAL(15, 3) NULL,
    ADD COLUMN `traderReportedAt` DATETIME(3) NULL;

-- Item requests: proposed price and stock (listing created on approval).
ALTER TABLE `item_requests` ADD COLUMN `price` DECIMAL(19, 4) NULL,
    ADD COLUMN `stock` INTEGER NULL;

-- Cabin orders: shipping note and expected arrival when marked SHIPPED.
ALTER TABLE `cabin_orders` ADD COLUMN `shippingNote` TEXT NULL,
    ADD COLUMN `shippingEta` DATETIME(3) NULL;

-- Used market: optional sold price when the seller marks a listing sold.
ALTER TABLE `used_listings` ADD COLUMN `soldPrice` DECIMAL(15, 3) NULL;
