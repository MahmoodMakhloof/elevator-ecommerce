-- Store availability per country (the open market is enabled separately by isEnabled).
ALTER TABLE `geo_countries` ADD COLUMN `storeEnabled` BOOLEAN NOT NULL DEFAULT false;
UPDATE `geo_countries` SET `storeEnabled` = true WHERE `code` = 'EG';

-- Verified pro pricing: optional per-listing price for verified technicians/companies.
ALTER TABLE `supplier_listings` ADD COLUMN `proPrice` DECIMAL(19, 4) NULL;

-- Orders priced for a verified pro pay suppliers their proPrice.
ALTER TABLE `orders` ADD COLUMN `proPricing` BOOLEAN NOT NULL DEFAULT false;
