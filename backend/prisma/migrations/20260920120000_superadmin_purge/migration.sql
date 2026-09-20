-- AlterTable
ALTER TABLE `users` ADD COLUMN `anonymizedAt` DATETIME(3) NULL,
    ADD COLUMN `isSuperAdmin` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `anonymizedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `purge_audits` (
    `id` VARCHAR(191) NOT NULL,
    `performedById` VARCHAR(191) NULL,
    `performedByEmail` VARCHAR(191) NOT NULL,
    `targetKind` ENUM('TRADER', 'USER', 'ORDER') NOT NULL,
    `targetId` VARCHAR(191) NOT NULL,
    `targetLabel` VARCHAR(191) NOT NULL,
    `mode` ENUM('PURGE', 'ANONYMIZE') NOT NULL,
    `forced` BOOLEAN NOT NULL DEFAULT false,
    `blockers` JSON NOT NULL,
    `counts` JSON NOT NULL,
    `snapshot` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `purge_audits_targetKind_targetId_idx`(`targetKind`, `targetId`),
    INDEX `purge_audits_performedById_idx`(`performedById`),
    INDEX `purge_audits_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `purge_audits` ADD CONSTRAINT `purge_audits_performedById_fkey` FOREIGN KEY (`performedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

