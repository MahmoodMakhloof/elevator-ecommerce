-- ========================================================
-- DELIVERY NOTE SYSTEM ENHANCEMENT MIGRATION
-- Description: Adds status, confirmation tracking, and 
--              commission integration to DeliveryNote system
-- Author: Senior System Designer
-- Date: 2026-01-09
-- ========================================================

-- Step 1: Create new enums for delivery note system
-- ========================================================

-- Delivery Note Status
ALTER TABLE `delivery_notes` 
  MODIFY COLUMN `status` ENUM('PENDING', 'CONFIRMED', 'REJECTED') 
  DEFAULT 'PENDING';

-- Add confirmation type enum (will be used for new column)
-- Note: MySQL doesn't support creating enums separately, 
-- so we'll add this as part of the column definition below

-- Step 2: Add new columns to delivery_notes table
-- ========================================================

-- Status tracking (if not exists)
ALTER TABLE `delivery_notes` 
  ADD COLUMN IF NOT EXISTS `status` 
  ENUM('PENDING', 'CONFIRMED', 'REJECTED') 
  DEFAULT 'PENDING' 
  AFTER `deliveredAt`;

-- Confirmation type
ALTER TABLE `delivery_notes` 
  ADD COLUMN `confirmationType` 
  ENUM('AUTO', 'VENDOR_CLICK', 'CLIENT_ACK', 'ADMIN_OVERRIDE') 
  NULL 
  AFTER `status`;

-- Confirmation timestamp
ALTER TABLE `delivery_notes` 
  ADD COLUMN `confirmedAt` 
  DATETIME 
  NULL 
  AFTER `confirmationType`;

-- Who confirmed (user ID)
ALTER TABLE `delivery_notes` 
  ADD COLUMN `confirmedBy` 
  VARCHAR(191) 
  NULL 
  AFTER `confirmedAt`;

-- Commission record link
ALTER TABLE `delivery_notes` 
  ADD COLUMN `commissionRecordId` 
  VARCHAR(191) 
  NULL 
  AFTER `customerDetails`;

-- Notes/metadata
ALTER TABLE `delivery_notes` 
  ADD COLUMN `notes` 
  TEXT 
  NULL 
  AFTER `commissionRecordId`;

-- Attachments (future: photos, signatures)
ALTER TABLE `delivery_notes` 
  ADD COLUMN `attachments` 
  JSON 
  NULL 
  AFTER `notes`;

-- Step 3: Add indexes for performance
-- ========================================================

-- Index on status for filtering
CREATE INDEX IF NOT EXISTS `delivery_notes_status_idx` 
  ON `delivery_notes` (`status`);

-- Index on commissionRecordId for joins
CREATE INDEX IF NOT EXISTS `delivery_notes_commissionRecordId_idx` 
  ON `delivery_notes` (`commissionRecordId`);

-- Index on confirmedAt for reporting
CREATE INDEX IF NOT EXISTS `delivery_notes_confirmedAt_idx` 
  ON `delivery_notes` (`confirmedAt`);

-- Compound index for trader + status queries
CREATE INDEX IF NOT EXISTS `delivery_notes_deliveredBy_status_idx` 
  ON `delivery_notes` (`deliveredBy`, `status`);

-- Step 4: Add unique constraints
-- ========================================================

-- Ensure one delivery note per SubOrder
-- Note: If constraint already exists, this will be ignored
ALTER TABLE `delivery_notes` 
  ADD CONSTRAINT `delivery_notes_subOrderId_unique` 
  UNIQUE (`subOrderId`);

-- Ensure one delivery note per commission record
ALTER TABLE `delivery_notes` 
  ADD CONSTRAINT `delivery_notes_commissionRecordId_unique` 
  UNIQUE (`commissionRecordId`);

-- Step 5: Add foreign key constraints
-- ========================================================

-- Link to commission record
ALTER TABLE `delivery_notes` 
  ADD CONSTRAINT `delivery_notes_commissionRecordId_fkey` 
  FOREIGN KEY (`commissionRecordId`) 
  REFERENCES `commission_records` (`id`) 
  ON DELETE SET NULL 
  ON UPDATE CASCADE;

-- Step 6: Data migration (if needed)
-- ========================================================

-- Set default status for existing records
UPDATE `delivery_notes` 
SET `status` = 'CONFIRMED' 
WHERE `deliveredAt` IS NOT NULL 
  AND `status` IS NULL;

-- Set default confirmationType for existing confirmed records
UPDATE `delivery_notes` 
SET `confirmationType` = 'VENDOR_CLICK',
    `confirmedAt` = `deliveredAt`,
    `confirmedBy` = `deliveredBy`
WHERE `status` = 'CONFIRMED' 
  AND `confirmationType` IS NULL;

-- Step 7: Update commission_records to link back to delivery notes
-- ========================================================

-- For existing commissions, link them to their delivery notes
UPDATE `delivery_notes` dn
INNER JOIN `commission_records` cr 
  ON dn.`subOrderId` = cr.`subOrderId`
SET dn.`commissionRecordId` = cr.`id`
WHERE dn.`commissionRecordId` IS NULL;

-- Step 8: Validation queries (optional - for verification)
-- ========================================================

-- Verify no orphaned delivery notes
-- SELECT * FROM delivery_notes WHERE subOrderId NOT IN (SELECT id FROM sub_orders);

-- Verify unique constraint
-- SELECT subOrderId, COUNT(*) FROM delivery_notes GROUP BY subOrderId HAVING COUNT(*) > 1;

-- Verify commission linkage
-- SELECT COUNT(*) FROM delivery_notes WHERE status = 'CONFIRMED' AND commissionRecordId IS NULL;

-- ========================================================
-- MIGRATION COMPLETE
-- ========================================================

-- Summary:
-- ✅ Added status enum (PENDING, CONFIRMED, REJECTED)
-- ✅ Added confirmationType enum (AUTO, VENDOR_CLICK, CLIENT_ACK, ADMIN_OVERRIDE)
-- ✅ Added confirmation tracking fields (confirmedAt, confirmedBy)
-- ✅ Added commission link (commissionRecordId)
-- ✅ Added metadata fields (notes, attachments)
-- ✅ Added indexes for performance
-- ✅ Added unique constraints for data integrity
-- ✅ Migrated existing data
-- ✅ Linked existing commissions

-- Next steps:
-- 1. Update Prisma schema to match these changes
-- 2. Run `npx prisma generate` to regenerate Prisma Client
-- 3. Deploy backend service updates
-- 4. Update frontend to use new fields
