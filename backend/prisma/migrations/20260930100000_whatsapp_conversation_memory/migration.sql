-- AlterTable
ALTER TABLE `whatsapp_conversations` ADD COLUMN `summary` TEXT NULL,
    ADD COLUMN `summaryUpdatedAt` DATETIME(3) NULL,
    ADD COLUMN `recentProducts` JSON NULL;
