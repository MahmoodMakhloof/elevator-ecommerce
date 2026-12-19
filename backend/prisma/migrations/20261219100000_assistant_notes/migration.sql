-- «مساعد مونترا» learning notes (facts pending admin approval, missed searches). Additive only.

-- CreateTable
CREATE TABLE `assistant_notes` (
    `id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `text` TEXT NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'PENDING',
    `hits` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `assistant_notes_status_kind_idx`(`status`, `kind`),
    UNIQUE INDEX `assistant_notes_kind_key_key`(`kind`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
