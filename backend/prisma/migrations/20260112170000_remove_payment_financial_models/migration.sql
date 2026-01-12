-- Remove deprecated financial models
-- Dropping: Payment, LedgerEntry, FinancialTransfer, FinancialTransferInvoice, FinancialAuditLog, WebhookEvent

-- First, remove foreign key constraints on Invoice that reference Payment
ALTER TABLE `invoices` DROP FOREIGN KEY IF EXISTS `invoices_paymentId_fkey`;
ALTER TABLE `invoices` DROP COLUMN IF EXISTS `paymentId`;

-- Remove LedgerEntry references to Payment
ALTER TABLE `ledger_entries` DROP FOREIGN KEY IF EXISTS `ledger_entries_paymentId_fkey`;
ALTER TABLE `ledger_entries` DROP FOREIGN KEY IF EXISTS `ledger_entries_financialTransferId_fkey`;

-- Drop FinancialAuditLog table (depends on FinancialTransfer and User)
DROP TABLE IF EXISTS `financial_audit_logs`;

-- Drop FinancialTransferInvoice table (depends on FinancialTransfer and Invoice)
DROP TABLE IF EXISTS `financial_transfer_invoices`;

-- Drop FinancialTransfer table (depends on User and TraderProfile)
DROP TABLE IF EXISTS `financial_transfers`;

-- Drop LedgerEntry table
DROP TABLE IF EXISTS `ledger_entries`;

-- Drop Payment table
DROP TABLE IF EXISTS `payments`;

-- Drop WebhookEvent table
DROP TABLE IF EXISTS `webhook_events`;
