-- Technicians INSTANT PR3 (docs/plans/TECHNICIANS_INSTANT_PLAN.md §8): payment through Montra. Additive only.

-- AlterTable (superset of every value; SERVICE_JOB_PAYOUT is new)
ALTER TABLE `wallet_transactions` MODIFY `reason` ENUM('CASHBACK', 'COMPENSATION', 'REFUND', 'TOPUP', 'PENALTY_FAILED_DELIVERY', 'DEPOSIT_FORFEIT', 'ADJUSTMENT', 'REFERRAL_REWARD', 'DEAL_CONFIRM_REWARD', 'SERVICE_JOB_PAYOUT') NOT NULL;

-- AlterTable
ALTER TABLE `service_job_payments` ADD COLUMN `refundAmount` DECIMAL(15, 3) NULL,
    ADD COLUMN `refundWalletTxId` VARCHAR(36) NULL,
    ADD COLUMN `refundedAt` DATETIME(3) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `service_job_payments_refundWalletTxId_key` ON `service_job_payments`(`refundWalletTxId`);
