-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `foundingFactorySince` DATETIME(3) NULL,
    ADD COLUMN `foundingFactoryUntil` DATETIME(3) NULL,
    ADD COLUMN `isFoundingFactory` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `founding_slots` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('SUPPLIER', 'FACTORY') NOT NULL,
    `countryCode` CHAR(2) NOT NULL,
    `slot` INTEGER NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `auto` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `founding_slots_kind_countryCode_slot_key`(`kind`, `countryCode`, `slot`),
    UNIQUE INDEX `founding_slots_traderId_kind_key`(`traderId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `trader_profiles_isFoundingFactory_countryCode_idx` ON `trader_profiles`(`isFoundingFactory`, `countryCode`);

-- AddForeignKey
ALTER TABLE `founding_slots` ADD CONSTRAINT `founding_slots_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: every existing founding supplier takes a numbered seat (in the order they became
-- founding) so the per-country counters and the cap include them. Safe to run on an empty table.
INSERT INTO `founding_slots` (`id`, `kind`, `countryCode`, `slot`, `traderId`, `auto`, `createdAt`)
SELECT UUID(), 'SUPPLIER', t.`countryCode`,
       ROW_NUMBER() OVER (PARTITION BY t.`countryCode` ORDER BY COALESCE(t.`foundingSince`, t.`createdAt`), t.`id`),
       t.`id`, false, CURRENT_TIMESTAMP(3)
FROM `trader_profiles` t
WHERE t.`isFoundingTrader` = true;
