-- Add idempotency key to wallet_transactions to prevent duplicate manual credits/debits
ALTER TABLE `wallet_transactions` ADD COLUMN `idempotencyKey` VARCHAR(191) NULL UNIQUE;
CREATE INDEX `wallet_transactions_idempotencyKey_idx` ON `wallet_transactions`(`idempotencyKey`);
