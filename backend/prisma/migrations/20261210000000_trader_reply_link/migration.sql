-- Trader reply by signed link (concierge item 2) + «light» WhatsApp-only traders. Additive only.

-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `lightAt` DATETIME(3) NULL,
    ADD COLUMN `lightClaimedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `trader_link_uses` (
    `id` VARCHAR(191) NOT NULL,
    `dispatchId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(20) NOT NULL,
    `ipHash` VARCHAR(32) NULL,
    `userAgent` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `trader_link_uses_dispatchId_createdAt_idx`(`dispatchId`, `createdAt`),
    INDEX `trader_link_uses_traderId_action_createdAt_idx`(`traderId`, `action`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `trader_link_uses` ADD CONSTRAINT `trader_link_uses_dispatchId_fkey` FOREIGN KEY (`dispatchId`) REFERENCES `part_request_dispatches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trader_link_uses` ADD CONSTRAINT `trader_link_uses_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
