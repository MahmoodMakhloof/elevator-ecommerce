-- Managed market mode (docs/OPEN_MARKET.md «وضع السوق»). Additive only: every existing row keeps
-- the old behaviour (OPEN requests, deals that are not managed).
ALTER TABLE `part_requests` ADD COLUMN `mode` VARCHAR(10) NOT NULL DEFAULT 'OPEN';

ALTER TABLE `market_deals`
  ADD COLUMN `managed` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `paymentChargeId` VARCHAR(36) NULL,
  ADD COLUMN `paymentStatus` VARCHAR(12) NULL,
  ADD COLUMN `paidAt` DATETIME(3) NULL,
  ADD COLUMN `payableBookedAt` DATETIME(3) NULL;

CREATE INDEX `market_deals_managed_paymentStatus_fulfilmentStatus_idx` ON `market_deals`(`managed`, `paymentStatus`, `fulfilmentStatus`);
