-- AlterTable
ALTER TABLE `payments` ADD COLUMN `payoutDirection` ENUM('PLATFORM_TO_TRADER', 'TRADER_TO_PLATFORM') NULL,
    ADD COLUMN `commissionAmount` DOUBLE NULL;

-- Update existing payouts to PLATFORM_TO_TRADER direction
UPDATE `payments` SET `payoutDirection` = 'PLATFORM_TO_TRADER' WHERE `isTraderPayout` = true AND `payoutDirection` IS NULL;

-- CreateIndex
CREATE INDEX `payments_payoutDirection_idx` ON `payments`(`payoutDirection`);

