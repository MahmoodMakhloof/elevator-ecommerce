-- Store availability per country (the open market is enabled separately by isEnabled).
ALTER TABLE `geo_countries` ADD COLUMN `storeEnabled` BOOLEAN NOT NULL DEFAULT false;
UPDATE `geo_countries` SET `storeEnabled` = true WHERE `code` = 'EG';

-- Orders that got the verified pro discount (Montra's commission partly waived;
-- suppliers are paid their normal price). See 20261201140000_pro_commission_discount.
ALTER TABLE `orders` ADD COLUMN `proPricing` BOOLEAN NOT NULL DEFAULT false;
