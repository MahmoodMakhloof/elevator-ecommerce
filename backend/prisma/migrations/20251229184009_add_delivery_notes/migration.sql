-- CreateTable
CREATE TABLE `delivery_notes` (
    `id` VARCHAR(191) NOT NULL,
    `deliveryNoteNumber` VARCHAR(191) NOT NULL,
    `subOrderId` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NULL,
    `items` JSON NOT NULL,
    `customerDetails` JSON NOT NULL,
    `deliveredAt` DATETIME(3) NULL,
    `deliveredBy` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `delivery_notes_deliveryNoteNumber_key`(`deliveryNoteNumber`),
    INDEX `delivery_notes_subOrderId_idx`(`subOrderId`),
    INDEX `delivery_notes_orderId_idx`(`orderId`),
    INDEX `delivery_notes_deliveredBy_idx`(`deliveredBy`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_deliveredBy_fkey` FOREIGN KEY (`deliveredBy`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

