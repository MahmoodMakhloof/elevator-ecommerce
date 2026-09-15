-- Add DELIVERY_FAILED to OrderStatus.
--
-- A parent order whose sub-orders failed delivery had no status to show, so it
-- stayed "Shipped" for the customer. MySQL enums are per column, and the
-- OrderStatus enum backs three tables, so each column is altered.
--
-- Additive only: existing values keep their positions and every row stays
-- valid, so this is safe to apply to a live table.

ALTER TABLE `orders`
  MODIFY `status` ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'DELIVERY_FAILED') NOT NULL DEFAULT 'PENDING';

ALTER TABLE `project_orders`
  MODIFY `status` ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'DELIVERY_FAILED') NOT NULL DEFAULT 'PENDING';

ALTER TABLE `cabin_orders`
  MODIFY `status` ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'DELIVERY_FAILED') NOT NULL DEFAULT 'PENDING';
