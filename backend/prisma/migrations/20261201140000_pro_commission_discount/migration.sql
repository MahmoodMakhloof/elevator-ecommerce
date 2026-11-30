-- Verified pro discount (backend/src/pricing-engine/pro-discount.ts): Montra waives
-- part of its commission for verified technicians/companies. Audit columns only;
-- supplier payouts are unchanged.
ALTER TABLE `orders`
    ADD COLUMN `proType` ENUM('TECHNICIAN', 'COMPANY') NULL,
    ADD COLUMN `proDiscount` DECIMAL(19, 4) NOT NULL DEFAULT 0;

ALTER TABLE `order_items`
    ADD COLUMN `regularPrice` DECIMAL(19, 4) NULL,
    ADD COLUMN `proDiscountPct` DECIMAL(5, 2) NULL,
    ADD COLUMN `commissionBefore` DECIMAL(19, 4) NULL;
