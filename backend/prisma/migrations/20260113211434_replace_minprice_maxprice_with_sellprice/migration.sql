-- AlterTable: Replace minPrice and maxPrice with sellPrice
-- Migration strategy: Use minPrice as initial sellPrice value (or average if minPrice was 0)

-- Step 1: Add the new sellPrice column (nullable initially)
ALTER TABLE `supplier_listings` ADD COLUMN `sellPrice` DOUBLE NULL;

-- Step 2: Populate sellPrice from existing data
-- Use minPrice if it exists and > 0, otherwise use maxPrice, otherwise default to 0
UPDATE `supplier_listings` 
SET `sellPrice` = CASE 
  WHEN `minPrice` > 0 THEN `minPrice`
  WHEN `maxPrice` > 0 THEN `maxPrice`
  ELSE 0
END;

-- Step 3: Make sellPrice NOT NULL after data migration
ALTER TABLE `supplier_listings` MODIFY COLUMN `sellPrice` DOUBLE NOT NULL;

-- Step 4: Drop the old columns
ALTER TABLE `supplier_listings` DROP COLUMN `minPrice`;
ALTER TABLE `supplier_listings` DROP COLUMN `maxPrice`;
