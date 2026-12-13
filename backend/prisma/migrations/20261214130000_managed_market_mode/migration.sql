-- Managed market (docs/OPEN_MARKET.md «وضع السوق»): per-request mode + the in-app chat. Additive only:
-- every existing request keeps mode OPEN and the old behaviour.
-- AlterTable
ALTER TABLE `part_requests` ADD COLUMN `mode` VARCHAR(10) NOT NULL DEFAULT 'OPEN';

-- CreateTable
CREATE TABLE `market_threads` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `offerId` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `traderUserId` VARCHAR(191) NOT NULL,
    `lastMessageAt` DATETIME(3) NULL,
    `lastMessagePreview` VARCHAR(160) NULL,
    `customerUnread` INTEGER NOT NULL DEFAULT 0,
    `traderUnread` INTEGER NOT NULL DEFAULT 0,
    `customerReadAt` DATETIME(3) NULL,
    `traderReadAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `market_threads_customerId_lastMessageAt_idx`(`customerId`, `lastMessageAt`),
    INDEX `market_threads_traderUserId_lastMessageAt_idx`(`traderUserId`, `lastMessageAt`),
    INDEX `market_threads_requestId_idx`(`requestId`),
    UNIQUE INDEX `market_threads_requestId_traderId_key`(`requestId`, `traderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `market_messages` (
    `id` VARCHAR(191) NOT NULL,
    `threadId` VARCHAR(191) NOT NULL,
    `senderRole` VARCHAR(10) NOT NULL,
    `senderUserId` VARCHAR(191) NULL,
    `kind` VARCHAR(8) NOT NULL DEFAULT 'TEXT',
    `body` TEXT NOT NULL,
    `rawBody` TEXT NULL,
    `attachments` JSON NULL,
    `masked` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `market_messages_threadId_createdAt_idx`(`threadId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `market_mask_attempts` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `role` VARCHAR(10) NOT NULL,
    `source` VARCHAR(8) NOT NULL,
    `threadId` VARCHAR(191) NULL,
    `requestId` VARCHAR(191) NULL,
    `messageId` VARCHAR(191) NULL,
    `kinds` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `market_mask_attempts_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `market_mask_attempts_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `market_threads` ADD CONSTRAINT `market_threads_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `part_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `market_threads` ADD CONSTRAINT `market_threads_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `market_messages` ADD CONSTRAINT `market_messages_threadId_fkey` FOREIGN KEY (`threadId`) REFERENCES `market_threads`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

