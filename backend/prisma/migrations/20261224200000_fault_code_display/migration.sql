-- What a fault code looks like on the display (lit bars), its group and its guides,
-- and an Arabic name for a board. Additive only.
ALTER TABLE `fault_code_models`
    ADD COLUMN `nameAr` VARCHAR(120) NULL;

ALTER TABLE `fault_codes`
    ADD COLUMN `segments` VARCHAR(8) NULL,
    ADD COLUMN `displayNoteAr` VARCHAR(160) NULL,
    ADD COLUMN `displayNoteEn` VARCHAR(160) NULL,
    ADD COLUMN `topic` VARCHAR(16) NULL,
    ADD COLUMN `guideSlugs` JSON NULL;
