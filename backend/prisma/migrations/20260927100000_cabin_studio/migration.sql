-- Montra Cabin Studio foundation: elevator-type profiles, render slots, style
-- grouping and share links.

ALTER TABLE `cabin_option_groups` ADD COLUMN `renderSlot` ENUM('WALL','CEILING','FLOOR','DOOR','COP','HANDRAIL','MIRROR','LIGHTING','NONE') NOT NULL DEFAULT 'NONE';

ALTER TABLE `cabin_models`
  ADD COLUMN `elevatorType` ENUM('PASSENGER','BED','FREIGHT','HOME') NOT NULL DEFAULT 'PASSENGER',
  ADD COLUMN `styleCode` VARCHAR(191) NULL,
  ADD COLUMN `isFeatured` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `ratedLoadKg` INTEGER NULL;
CREATE INDEX `cabin_models_elevatorType_idx` ON `cabin_models`(`elevatorType`);

ALTER TABLE `cabin_designs`
  ADD COLUMN `name` VARCHAR(191) NULL,
  ADD COLUMN `elevatorType` ENUM('PASSENGER','BED','FREIGHT','HOME') NOT NULL DEFAULT 'PASSENGER',
  ADD COLUMN `ratedLoadKg` INTEGER NULL,
  ADD COLUMN `shareToken` VARCHAR(191) NULL,
  ADD COLUMN `sharedAt` DATETIME(3) NULL;
CREATE UNIQUE INDEX `cabin_designs_shareToken_key` ON `cabin_designs`(`shareToken`);
