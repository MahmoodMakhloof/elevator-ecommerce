-- Fix commission record unique constraints
-- MySQL treats NULL as a unique value in UNIQUE constraints, which causes issues
-- when trying to insert multiple records with NULL subOrderId or projectOrderId

-- Drop the existing unique constraints if they exist
DROP INDEX IF EXISTS `commission_records_subOrderId_key` ON `commission_records`;
DROP INDEX IF EXISTS `commission_records_projectOrderId_key` ON `commission_records`;

-- Drop existing regular indexes if they exist (in case of retry)
DROP INDEX IF EXISTS `commission_records_subOrderId_idx` ON `commission_records`;
DROP INDEX IF EXISTS `commission_records_projectOrderId_idx` ON `commission_records`;

-- Add regular indexes for performance (not unique)
-- Uniqueness will be enforced at application level via findFirst checks
CREATE INDEX `commission_records_subOrderId_idx` ON `commission_records`(`subOrderId`);
CREATE INDEX `commission_records_projectOrderId_idx` ON `commission_records`(`projectOrderId`);
