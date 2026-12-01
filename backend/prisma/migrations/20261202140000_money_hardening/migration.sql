-- MONEY HARDENING (docs/STORE.md "Refunds of held money"): durable, exactly-once
-- refund of a hold's wallet part (and of a confirmed hold cancelled by the
-- sub-order roll-up). Additive only; no backfill.

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `walletRefundPending` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `walletRefundedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `cabin_orders` ADD COLUMN `walletRefundPending` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `walletRefundedAt` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `orders_walletRefundPending_idx` ON `orders`(`walletRefundPending`);

-- CreateIndex
CREATE INDEX `cabin_orders_walletRefundPending_idx` ON `cabin_orders`(`walletRefundPending`);
