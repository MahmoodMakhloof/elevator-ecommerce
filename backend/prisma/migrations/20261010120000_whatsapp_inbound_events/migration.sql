-- Durable inbox for WhatsApp webhook deliveries (additive: one new table, nothing existing changes).
-- CreateTable
CREATE TABLE `whatsapp_inbound_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `providerMessageId` VARCHAR(191) NOT NULL,
    `chatId` VARCHAR(191) NOT NULL,
    `payload` JSON NOT NULL,
    `status` ENUM('RECEIVED', 'PROCESSING', 'DONE', 'FAILED') NOT NULL DEFAULT 'RECEIVED',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` TEXT NULL,
    `outcome` VARCHAR(191) NULL,
    `lockedAt` DATETIME(3) NULL,
    `retryAfter` DATETIME(3) NULL,
    `processedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_inbound_events_providerMessageId_key`(`providerMessageId`),
    INDEX `whatsapp_inbound_events_chatId_status_idx`(`chatId`, `status`),
    INDEX `whatsapp_inbound_events_status_retryAfter_idx`(`status`, `retryAfter`),
    INDEX `whatsapp_inbound_events_status_lockedAt_idx`(`status`, `lockedAt`),
    INDEX `whatsapp_inbound_events_status_processedAt_idx`(`status`, `processedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

