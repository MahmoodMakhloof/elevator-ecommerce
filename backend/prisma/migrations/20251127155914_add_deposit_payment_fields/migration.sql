-- AlterTable
ALTER TABLE `invoices` ADD COLUMN `dueDate` DATETIME(3) NULL,
    ADD COLUMN `pdfGeneratedAt` DATETIME(3) NULL,
    ADD COLUMN `platformFee` DOUBLE NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `orders` MODIFY `paymentStatus` ENUM('PENDING', 'DEPOSIT_PAID', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE `payments` ADD COLUMN `completedAt` DATETIME(3) NULL;
