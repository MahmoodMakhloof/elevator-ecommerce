-- Concierge item 1: any channel becomes a request. Additive only.

-- A request logged by an admin from a phone call.
ALTER TABLE `part_requests` MODIFY `source` ENUM('APP', 'WEB', 'WHATSAPP', 'PHONE') NOT NULL DEFAULT 'APP';
ALTER TABLE `service_jobs` MODIFY `source` ENUM('APP', 'WEB', 'WHATSAPP', 'PHONE') NOT NULL DEFAULT 'APP';

-- Who opened it for the customer.
ALTER TABLE `part_requests` ADD COLUMN `createdByAdminId` VARCHAR(191) NULL;
CREATE INDEX `part_requests_createdByAdminId_createdAt_idx` ON `part_requests`(`createdByAdminId`, `createdAt`);

-- Shadow customers (phone-only, created by an admin; a WhatsApp-code sign-in takes them over).
ALTER TABLE `users` ADD COLUMN `isShadow` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `claimedAt` DATETIME(3) NULL;

-- Inbound WhatsApp photos / voice notes kept in private storage.
ALTER TABLE `whatsapp_messages` ADD COLUMN `mediaFile` VARCHAR(64) NULL,
    ADD COLUMN `mediaKind` VARCHAR(10) NULL,
    ADD COLUMN `mediaMime` VARCHAR(100) NULL;
