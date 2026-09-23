-- CreateTable
CREATE TABLE `project_quotes` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `offerId` VARCHAR(191) NOT NULL,
    `supplierCost` DECIMAL(19, 4) NOT NULL,
    `customerPrice` DECIMAL(19, 4) NOT NULL,
    `deliveryDays` INTEGER NOT NULL,
    `status` ENUM('PUBLISHED', 'ACCEPTED', 'REJECTED', 'SUPERSEDED') NOT NULL DEFAULT 'PUBLISHED',
    `note` TEXT NULL,
    `rejectionReason` TEXT NULL,
    `publishedById` VARCHAR(191) NOT NULL,
    `publishedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `project_quotes_projectId_idx`(`projectId`),
    INDEX `project_quotes_offerId_idx`(`offerId`),
    INDEX `project_quotes_publishedById_idx`(`publishedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `project_quotes` ADD CONSTRAINT `project_quotes_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_quotes` ADD CONSTRAINT `project_quotes_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `supplier_offers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_quotes` ADD CONSTRAINT `project_quotes_publishedById_fkey` FOREIGN KEY (`publishedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

