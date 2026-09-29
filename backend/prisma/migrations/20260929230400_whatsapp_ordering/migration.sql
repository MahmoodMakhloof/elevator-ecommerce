-- AlterTable
ALTER TABLE `users` ADD COLUMN `whatsappChatId` VARCHAR(191) NULL,
    ADD COLUMN `whatsappLinkCode` VARCHAR(191) NULL,
    ADD COLUMN `whatsappLinkCodeExpires` DATETIME(3) NULL,
    ADD COLUMN `whatsappLinkedAt` DATETIME(3) NULL,
    ADD COLUMN `whatsappNotify` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `whatsappPhone` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `whatsapp_order_notices` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `event` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `whatsapp_order_notices_orderId_event_key`(`orderId`, `event`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cart_shares` (
    `id` VARCHAR(191) NOT NULL,
    `items` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `cart_shares_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `users_whatsappChatId_key` ON `users`(`whatsappChatId`);

-- CreateIndex
CREATE UNIQUE INDEX `users_whatsappLinkCode_key` ON `users`(`whatsappLinkCode`);

-- AddForeignKey
ALTER TABLE `whatsapp_order_notices` ADD CONSTRAINT `whatsapp_order_notices_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

