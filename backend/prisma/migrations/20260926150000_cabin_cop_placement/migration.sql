-- Control panel (COP) position on a cabin design: { wall, offsetMm }.
ALTER TABLE `cabin_designs` ADD COLUMN `copPlacement` JSON NULL;
