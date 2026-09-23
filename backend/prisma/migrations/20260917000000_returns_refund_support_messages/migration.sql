-- Returns: admin-recorded customer refund + one-shot stuck escalation marker
ALTER TABLE `return_requests`
    ADD COLUMN `refundMethod` ENUM('WALLET', 'BANK_TRANSFER', 'INSTAPAY', 'CASH') NULL,
    ADD COLUMN `refundReference` VARCHAR(191) NULL,
    ADD COLUMN `refundAmount` DECIMAL(19, 4) NULL,
    ADD COLUMN `refundedAt` DATETIME(3) NULL,
    ADD COLUMN `escalatedAt` DATETIME(3) NULL;

-- Support: two-way ticket thread
CREATE TABLE `support_ticket_messages` (
    `id` VARCHAR(191) NOT NULL,
    `ticketId` VARCHAR(191) NOT NULL,
    `authorUserId` VARCHAR(191) NOT NULL,
    `authorRole` ENUM('ADMIN', 'TRADER', 'CUSTOMER', 'CABIN_MANUFACTURER', 'FINANCE') NOT NULL,
    `body` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `support_ticket_messages_ticketId_createdAt_idx`(`ticketId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `support_ticket_messages` ADD CONSTRAINT `support_ticket_messages_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `support_tickets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
