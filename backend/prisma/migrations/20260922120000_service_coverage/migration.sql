-- AlterTable
ALTER TABLE `sections` ADD COLUMN `ordersEnabled` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `service_requests` ADD COLUMN `sectionId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `service_coverage` (
    `id` VARCHAR(191) NOT NULL,
    `sectionId` VARCHAR(191) NOT NULL,
    `type` ENUM('NEW_INSTALLATION', 'REPAIR', 'MAINTENANCE_CONTRACT', 'MODERNIZATION') NOT NULL,
    `isEnabled` BOOLEAN NOT NULL DEFAULT true,
    `inspectionFee` DECIMAL(19, 4) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `service_coverage_type_isEnabled_idx`(`type`, `isEnabled`),
    UNIQUE INDEX `service_coverage_sectionId_type_key`(`sectionId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `service_requests_sectionId_idx` ON `service_requests`(`sectionId`);

-- AddForeignKey
ALTER TABLE `service_coverage` ADD CONSTRAINT `service_coverage_sectionId_fkey` FOREIGN KEY (`sectionId`) REFERENCES `sections`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `service_requests` ADD CONSTRAINT `service_requests_sectionId_fkey` FOREIGN KEY (`sectionId`) REFERENCES `sections`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

