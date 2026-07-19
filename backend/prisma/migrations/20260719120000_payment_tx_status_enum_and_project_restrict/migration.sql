-- 1. Normalize legacy data, then convert payment_transactions.status from a
--    free VARCHAR to a proper enum. "CANCELED" was written by an old cron.
UPDATE `payment_transactions` SET `status` = 'CANCELLED' WHERE `status` = 'CANCELED';
-- Anything outside the known set becomes FAILED (defensive; none expected).
UPDATE `payment_transactions`
SET `status` = 'FAILED'
WHERE `status` NOT IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED');

ALTER TABLE `payment_transactions`
  MODIFY `status` ENUM('PENDING', 'PAID', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING';

-- 2. A project with orders is a financial record: block project deletion at
--    the DB level (was ON DELETE CASCADE).
ALTER TABLE `project_orders` DROP FOREIGN KEY `project_orders_projectId_fkey`;
ALTER TABLE `project_orders`
  ADD CONSTRAINT `project_orders_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;
