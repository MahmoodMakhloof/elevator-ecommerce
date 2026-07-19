-- Composite indexes for common list/query patterns
CREATE INDEX `commission_records_traderId_status_accruedAt_idx` ON `commission_records`(`traderId`, `status`, `accruedAt`);
CREATE INDEX `notifications_userId_read_createdAt_idx` ON `notifications`(`userId`, `read`, `createdAt`);
CREATE INDEX `orders_userId_createdAt_idx` ON `orders`(`userId`, `createdAt`);
CREATE UNIQUE INDEX `payment_transactions_paymobTransactionId_key` ON `payment_transactions`(`paymobTransactionId`);
CREATE INDEX `supplier_listings_itemId_supplierId_status_idx` ON `supplier_listings`(`itemId`, `supplierId`, `status`);
CREATE INDEX `wallet_transactions_walletId_reason_createdAt_idx` ON `wallet_transactions`(`walletId`, `reason`, `createdAt`);

-- DB-level guards for inventory and financial invariants
ALTER TABLE `supplier_listings`
    ADD CONSTRAINT `supplier_listings_stock_nonnegative` CHECK (`stock` >= 0),
    ADD CONSTRAINT `supplier_listings_reserved_stock_nonnegative` CHECK (`reservedStock` >= 0),
    ADD CONSTRAINT `supplier_listings_reserved_not_exceeds_stock` CHECK (`reservedStock` <= `stock`);

ALTER TABLE `customer_wallets`
    ADD CONSTRAINT `customer_wallets_balance_nonnegative` CHECK (`balance` >= 0);

ALTER TABLE `trader_profiles`
    ADD CONSTRAINT `trader_profiles_commission_balance_nonnegative` CHECK (`commissionBalance` >= 0);

ALTER TABLE `wallet_topups`
    ADD CONSTRAINT `wallet_topups_amount_positive` CHECK (`amount` > 0);

ALTER TABLE `wallet_transactions`
    ADD CONSTRAINT `wallet_transactions_amount_nonnegative` CHECK (`amount` >= 0);
