-- AlterTable: Extend SubOrderStatus enum to add DELIVERY_FAILED and RE_SCHEDULED
ALTER TABLE `sub_orders` MODIFY `status` ENUM('PENDING', 'CONFIRMED', 'ASSIGNED', 'ACCEPTED', 'SHIPPED', 'DELIVERED', 'DELIVERY_FAILED', 'RE_SCHEDULED', 'CASH_RECEIVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING';

-- AlterTable: Add delivery failure and rescheduling fields to SubOrder
ALTER TABLE `sub_orders` 
    ADD COLUMN `deliveryFailedAt` DATETIME(3) NULL,
    ADD COLUMN `deliveryFailureReason` JSON NULL,
    ADD COLUMN `reScheduledAt` DATETIME(3) NULL,
    ADD COLUMN `cancellationReason` TEXT NULL;
