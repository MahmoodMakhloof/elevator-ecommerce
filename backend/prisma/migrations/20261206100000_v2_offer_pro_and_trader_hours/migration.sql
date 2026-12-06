-- v2 API gaps (docs/API_V2.md): per-offer «سعر PRO» flag and optional trader opening hours.
-- Additive only: both columns have safe defaults, no data is touched.

-- AlterTable
ALTER TABLE `part_offers` ADD COLUMN `proPrice` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `openingHours` JSON NULL;
