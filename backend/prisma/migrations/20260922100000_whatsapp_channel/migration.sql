-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `whatsappChatId` VARCHAR(191) NULL,
    ADD COLUMN `whatsappLinkCode` VARCHAR(191) NULL,
    ADD COLUMN `whatsappLinkCodeExpires` DATETIME(3) NULL,
    ADD COLUMN `whatsappLinkedAt` DATETIME(3) NULL,
    ADD COLUMN `whatsappNotify` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `whatsappPhone` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `whatsapp_conversations` (
    `id` VARCHAR(191) NOT NULL,
    `chatId` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NULL,
    `displayName` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NULL,
    `mode` ENUM('BOT', 'HUMAN') NOT NULL DEFAULT 'BOT',
    `humanUntil` DATETIME(3) NULL,
    `unread` INTEGER NOT NULL DEFAULT 0,
    `lastInboundAt` DATETIME(3) NULL,
    `lastMessageAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_conversations_chatId_key`(`chatId`),
    INDEX `whatsapp_conversations_lastMessageAt_idx`(`lastMessageAt`),
    INDEX `whatsapp_conversations_traderId_idx`(`traderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_messages` (
    `id` VARCHAR(191) NOT NULL,
    `conversationId` VARCHAR(191) NOT NULL,
    `direction` ENUM('IN', 'OUT') NOT NULL,
    `kind` ENUM('CUSTOMER', 'AI', 'AGENT', 'NOTIFICATION', 'SYSTEM') NOT NULL,
    `body` TEXT NOT NULL,
    `status` ENUM('RECEIVED', 'QUEUED', 'SENT', 'FAILED', 'SKIPPED') NOT NULL,
    `proactive` BOOLEAN NOT NULL DEFAULT false,
    `waMessageId` VARCHAR(191) NULL,
    `notificationId` VARCHAR(191) NULL,
    `sentByUserId` VARCHAR(191) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `error` TEXT NULL,
    `sendAfter` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `sentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `whatsapp_messages_waMessageId_key`(`waMessageId`),
    INDEX `whatsapp_messages_status_sendAfter_idx`(`status`, `sendAfter`),
    INDEX `whatsapp_messages_conversationId_createdAt_idx`(`conversationId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_config` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `botEnabled` BOOLEAN NOT NULL DEFAULT true,
    `notificationsEnabled` BOOLEAN NOT NULL DEFAULT true,
    `dailyProactiveCap` INTEGER NOT NULL DEFAULT 150,
    `maxPerMinute` INTEGER NOT NULL DEFAULT 8,
    `handoffHours` INTEGER NOT NULL DEFAULT 12,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `trader_profiles_whatsappChatId_key` ON `trader_profiles`(`whatsappChatId`);

-- CreateIndex
CREATE UNIQUE INDEX `trader_profiles_whatsappLinkCode_key` ON `trader_profiles`(`whatsappLinkCode`);

-- AddForeignKey
ALTER TABLE `whatsapp_conversations` ADD CONSTRAINT `whatsapp_conversations_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_messages` ADD CONSTRAINT `whatsapp_messages_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `whatsapp_conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

