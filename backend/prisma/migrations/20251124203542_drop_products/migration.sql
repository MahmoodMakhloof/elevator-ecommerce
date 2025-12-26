/*
  Warnings:

  - The values [PRODUCT_CREATED,PRODUCT_UPDATED,PRODUCT_DELETED] on the enum `activity_logs_type` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `productId` on the `favorites` table. All the data in the column will be lost.
  - You are about to drop the column `productId` on the `order_items` table. All the data in the column will be lost.
  - You are about to drop the column `productId` on the `reviews` table. All the data in the column will be lost.
  - You are about to drop the column `productId` on the `supplier_offer_items` table. All the data in the column will be lost.
  - You are about to drop the `product_images` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `products` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[userId,itemId]` on the table `favorites` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `itemId` to the `favorites` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE `favorites` DROP FOREIGN KEY `favorites_productId_fkey`;

-- DropForeignKey
ALTER TABLE `order_items` DROP FOREIGN KEY `order_items_productId_fkey`;

-- DropForeignKey
ALTER TABLE `product_images` DROP FOREIGN KEY `product_images_productId_fkey`;

-- DropForeignKey
ALTER TABLE `products` DROP FOREIGN KEY `products_categoryId_fkey`;

-- DropForeignKey
ALTER TABLE `products` DROP FOREIGN KEY `products_traderId_fkey`;

-- DropForeignKey
ALTER TABLE `reviews` DROP FOREIGN KEY `reviews_productId_fkey`;

-- DropForeignKey
ALTER TABLE `supplier_offer_items` DROP FOREIGN KEY `supplier_offer_items_productId_fkey`;

-- DropIndex
DROP INDEX `favorites_userId_productId_key` ON `favorites`;

-- AlterTable
ALTER TABLE `activity_logs` MODIFY `type` ENUM('ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_STATUS_CHANGED', 'ORDER_DELETED', 'ITEM_CREATED', 'ITEM_UPDATED', 'ITEM_DELETED', 'LISTING_CREATED', 'LISTING_UPDATED', 'LISTING_DELETED', 'USER_CREATED', 'USER_UPDATED', 'USER_DELETED', 'USER_STATUS_CHANGED', 'TRADER_CREATED', 'TRADER_UPDATED', 'TRADER_DELETED', 'TRADER_STATUS_CHANGED', 'CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED', 'SUPPORT_TICKET_CREATED', 'SUPPORT_TICKET_UPDATED', 'PAYMENT_PROCESSED', 'LOGIN', 'LOGOUT', 'SYSTEM_EVENT') NOT NULL;

-- AlterTable
ALTER TABLE `favorites` DROP COLUMN `productId`,
    ADD COLUMN `itemId` VARCHAR(191) NOT NULL;

-- AlterTable
ALTER TABLE `order_items` DROP COLUMN `productId`;

-- AlterTable
ALTER TABLE `reviews` DROP COLUMN `productId`,
    ADD COLUMN `itemId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `supplier_offer_items` DROP COLUMN `productId`,
    ADD COLUMN `itemId` VARCHAR(191) NULL;

-- DropTable
DROP TABLE `product_images`;

-- DropTable
DROP TABLE `products`;

-- CreateIndex
CREATE INDEX `favorites_itemId_idx` ON `favorites`(`itemId`);

-- CreateIndex
CREATE UNIQUE INDEX `favorites_userId_itemId_key` ON `favorites`(`userId`, `itemId`);

-- CreateIndex
CREATE INDEX `reviews_itemId_idx` ON `reviews`(`itemId`);

-- CreateIndex
CREATE INDEX `supplier_offer_items_itemId_idx` ON `supplier_offer_items`(`itemId`);

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `favorites` ADD CONSTRAINT `favorites_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
