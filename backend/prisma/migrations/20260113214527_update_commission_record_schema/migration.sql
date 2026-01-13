-- AlterTable: Replace commissionRate, baseAmount, commissionAmount with supplierPrice, sellingPrice, margin
-- Migration strategy: Get values from SubOrder table

-- Step 1: Add the new columns (nullable initially)
ALTER TABLE `commission_records` ADD COLUMN `supplierPrice` DOUBLE NULL;
ALTER TABLE `commission_records` ADD COLUMN `sellingPrice` DOUBLE NULL;
ALTER TABLE `commission_records` ADD COLUMN `margin` DOUBLE NULL;

-- Step 2: Populate new columns from SubOrder
UPDATE `commission_records` cr
INNER JOIN `sub_orders` so ON cr.subOrderId = so.id
SET 
  cr.supplierPrice = COALESCE(so.internalPrice, 0),
  cr.sellingPrice = COALESCE(so.total, 0),
  cr.margin = COALESCE(so.adminMargin, 0);

-- Step 3: Make new columns NOT NULL after data migration
ALTER TABLE `commission_records` MODIFY COLUMN `supplierPrice` DOUBLE NOT NULL;
ALTER TABLE `commission_records` MODIFY COLUMN `sellingPrice` DOUBLE NOT NULL;
ALTER TABLE `commission_records` MODIFY COLUMN `margin` DOUBLE NOT NULL;

-- Step 4: Drop the old columns
ALTER TABLE `commission_records` DROP COLUMN `commissionRate`;
ALTER TABLE `commission_records` DROP COLUMN `baseAmount`;
ALTER TABLE `commission_records` DROP COLUMN `commissionAmount`;
