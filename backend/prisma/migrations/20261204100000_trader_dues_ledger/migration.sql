-- TRADER DUES LEDGER (docs/MONEY.md, reorg phase 2A): commission_ledger_entries is
-- the one authoritative ledger of what a trader owes / is owed. Every entry gets
-- an exactly-once idempotency key; trader_profiles.commissionBalance is a cache
-- of the chain tip, written only together with an entry.
--
-- Backfill: existing rows get the key the code now writes for the same money
-- movement (first row per movement), every other row a unique LEGACY:<id> key.
-- Every UPDATE only fills NULL keys, so the backfill is safe to re-run.

-- AlterTable
ALTER TABLE `commission_ledger_entries` ADD COLUMN `idempotencyKey` VARCHAR(191) NULL;

-- Backfill: one key per (entry type, commission record) for accrual-side movements
UPDATE `commission_ledger_entries` e
JOIN (
  SELECT `id`, `entryType`, `commissionRecordId`,
         ROW_NUMBER() OVER (PARTITION BY `entryType`, `commissionRecordId` ORDER BY `createdAt`, `id`) AS rn
  FROM `commission_ledger_entries`
  WHERE `commissionRecordId` IS NOT NULL
    AND `entryType` IN ('ACCRUED', 'DEPOSIT_PAYABLE', 'WAIVED')
) k ON k.`id` = e.`id`
SET e.`idempotencyKey` = CONCAT(k.`entryType`, ':', k.`commissionRecordId`)
WHERE e.`idempotencyKey` IS NULL AND k.rn = 1;

-- Backfill: invoice payments (one per invoice)
UPDATE `commission_ledger_entries` e
JOIN (
  SELECT `id`, `invoiceId`,
         ROW_NUMBER() OVER (PARTITION BY `invoiceId` ORDER BY `createdAt`, `id`) AS rn
  FROM `commission_ledger_entries`
  WHERE `entryType` = 'PAID' AND `invoiceId` IS NOT NULL
) k ON k.`id` = e.`id`
SET e.`idempotencyKey` = CONCAT('PAID:invoice:', k.`invoiceId`)
WHERE e.`idempotencyKey` IS NULL AND k.rn = 1;

-- Backfill: dues collected straight from a cabin deposit (one per record)
UPDATE `commission_ledger_entries` e
JOIN (
  SELECT `id`, `commissionRecordId`,
         ROW_NUMBER() OVER (PARTITION BY `commissionRecordId` ORDER BY `createdAt`, `id`) AS rn
  FROM `commission_ledger_entries`
  WHERE `entryType` = 'PAID' AND `invoiceId` IS NULL AND `commissionRecordId` IS NOT NULL
) k ON k.`id` = e.`id`
SET e.`idempotencyKey` = CONCAT('PAID:record:', k.`commissionRecordId`)
WHERE e.`idempotencyKey` IS NULL AND k.rn = 1;

-- Backfill: refund reversals (one per record and return)
UPDATE `commission_ledger_entries` e
JOIN (
  SELECT `id`, `entryType`, `commissionRecordId`,
         JSON_UNQUOTE(JSON_EXTRACT(`metadata`, '$.returnRequestId')) AS returnRequestId,
         ROW_NUMBER() OVER (
           PARTITION BY `entryType`, `commissionRecordId`, JSON_UNQUOTE(JSON_EXTRACT(`metadata`, '$.returnRequestId'))
           ORDER BY `createdAt`, `id`
         ) AS rn
  FROM `commission_ledger_entries`
  WHERE `entryType` IN ('REVERSED', 'DEPOSIT_PAYABLE_REVERSED')
    AND `commissionRecordId` IS NOT NULL
    AND JSON_TYPE(JSON_EXTRACT(`metadata`, '$.returnRequestId')) = 'STRING'
) k ON k.`id` = e.`id`
SET e.`idempotencyKey` = CONCAT(k.`entryType`, ':', k.`commissionRecordId`, ':', k.returnRequestId)
WHERE e.`idempotencyKey` IS NULL AND k.rn = 1 AND CHAR_LENGTH(CONCAT(k.`entryType`, ':', k.`commissionRecordId`, ':', k.returnRequestId)) <= 191;

-- Backfill: supplier payouts (one per trader and transfer reference)
UPDATE `commission_ledger_entries` e
JOIN (
  SELECT `id`, `traderId`,
         JSON_UNQUOTE(JSON_EXTRACT(`metadata`, '$.reference')) AS reference,
         ROW_NUMBER() OVER (
           PARTITION BY `traderId`, JSON_UNQUOTE(JSON_EXTRACT(`metadata`, '$.reference'))
           ORDER BY `createdAt`, `id`
         ) AS rn
  FROM `commission_ledger_entries`
  WHERE `entryType` = 'PAYOUT'
    AND JSON_UNQUOTE(JSON_EXTRACT(`metadata`, '$.kind')) = 'SUPPLIER_PAYOUT'
    AND JSON_TYPE(JSON_EXTRACT(`metadata`, '$.reference')) = 'STRING'
) k ON k.`id` = e.`id`
SET e.`idempotencyKey` = CASE
    WHEN CHAR_LENGTH(CONCAT('PAYOUT:ref:', k.`traderId`, ':', k.reference)) <= 191
      THEN CONCAT('PAYOUT:ref:', k.`traderId`, ':', k.reference)
    ELSE CONCAT('PAYOUT:refsha:', k.`traderId`, ':', SHA2(k.reference, 256))
  END
WHERE e.`idempotencyKey` IS NULL AND k.rn = 1;

-- Backfill: cabin deposit settlements (one per record)
UPDATE `commission_ledger_entries` e
JOIN (
  SELECT `id`, `commissionRecordId`,
         ROW_NUMBER() OVER (PARTITION BY `commissionRecordId` ORDER BY `createdAt`, `id`) AS rn
  FROM `commission_ledger_entries`
  WHERE `entryType` = 'PAYOUT'
    AND `commissionRecordId` IS NOT NULL
    AND JSON_UNQUOTE(JSON_EXTRACT(`metadata`, '$.kind')) = 'CABIN_DEPOSIT_SETTLEMENT'
) k ON k.`id` = e.`id`
SET e.`idempotencyKey` = CONCAT('PAYOUT:cabin:', k.`commissionRecordId`)
WHERE e.`idempotencyKey` IS NULL AND k.rn = 1;

-- Backfill: anything else (duplicates of a movement, hand-written rows) keeps a
-- unique legacy key so the reconciliation report can still point at it.
UPDATE `commission_ledger_entries`
SET `idempotencyKey` = CONCAT('LEGACY:', `id`)
WHERE `idempotencyKey` IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX `commission_ledger_entries_idempotencyKey_key` ON `commission_ledger_entries`(`idempotencyKey`);
