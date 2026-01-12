-- Remove deprecated financial models
-- Dropping: Payment, LedgerEntry, FinancialTransfer, FinancialTransferInvoice, FinancialAuditLog, WebhookEvent

-- Temporarily disable foreign key checks
SET FOREIGN_KEY_CHECKS = 0;

-- Drop FinancialAuditLog table first (depends on FinancialTransfer)
DROP TABLE IF EXISTS `financial_audit_logs`;

-- Drop FinancialTransferInvoice table (depends on FinancialTransfer and Invoice)
DROP TABLE IF EXISTS `financial_transfer_invoices`;

-- Drop LedgerEntry table
DROP TABLE IF EXISTS `ledger_entries`;

-- Drop Payment table
DROP TABLE IF EXISTS `payments`;

-- Drop FinancialTransfer table
DROP TABLE IF EXISTS `financial_transfers`;

-- Drop WebhookEvent table
DROP TABLE IF EXISTS `webhook_events`;

-- Re-enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- Drop foreign key from invoices table first, then drop the column
-- Drop the foreign key constraint
SET @fkExists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS 
                 WHERE CONSTRAINT_SCHEMA = DATABASE() 
                 AND TABLE_NAME = 'invoices' 
                 AND CONSTRAINT_NAME = 'invoices_paymentId_fkey');

SET @dropFkSql = IF(@fkExists > 0, 
                    'ALTER TABLE `invoices` DROP FOREIGN KEY `invoices_paymentId_fkey`', 
                    'SELECT 1');
PREPARE dropFk FROM @dropFkSql;
EXECUTE dropFk;
DEALLOCATE PREPARE dropFk;

-- Now drop the paymentId column
SET @colExists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'invoices'
                  AND COLUMN_NAME = 'paymentId');

SET @dropColSql = IF(@colExists > 0,
                     'ALTER TABLE `invoices` DROP COLUMN `paymentId`',
                     'SELECT 1');
PREPARE dropCol FROM @dropColSql;
EXECUTE dropCol;
DEALLOCATE PREPARE dropCol;
