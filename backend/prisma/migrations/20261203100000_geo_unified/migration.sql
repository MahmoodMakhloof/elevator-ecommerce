-- Geo unification (workstream 1A, docs/GEOGRAPHY.md).
-- One geography: Country (geo_countries) + Region (regions). Legacy Sections
-- stay as the delivery zones of regions (1:1 via sections.regionId) so the
-- shipping estimate, trader coverage and service coverage keep working.
-- Additive only: no column or table is dropped; `governorate` texts stay as
-- display snapshots, deprecated in favour of `regionId`.

-- 1. Country commercial config ----------------------------------------------
ALTER TABLE `geo_countries`
    ADD COLUMN `mobilePattern` VARCHAR(120) NULL,
    ADD COLUMN `phoneMinLength` INTEGER NULL,
    ADD COLUMN `phoneMaxLength` INTEGER NULL,
    ADD COLUMN `paymentMethods` JSON NULL,
    ADD COLUMN `defaultLocale` VARCHAR(8) NOT NULL DEFAULT 'ar';

-- 2. Region: coordinates + store flag ----------------------------------------
ALTER TABLE `regions`
    ADD COLUMN `latitude` DOUBLE NULL,
    ADD COLUMN `longitude` DOUBLE NULL,
    ADD COLUMN `ordersEnabled` BOOLEAN NOT NULL DEFAULT true;

-- 3. Section → Region link (1:1) ---------------------------------------------
ALTER TABLE `sections` ADD COLUMN `regionId` VARCHAR(191) NULL;
CREATE UNIQUE INDEX `sections_regionId_key` ON `sections`(`regionId`);

-- 4. regionId next to every legacy governorate text ---------------------------
ALTER TABLE `trader_profiles` ADD COLUMN `regionId` VARCHAR(191) NULL;
CREATE INDEX `trader_profiles_regionId_idx` ON `trader_profiles`(`regionId`);
ALTER TABLE `addresses` ADD COLUMN `regionId` VARCHAR(191) NULL;
CREATE INDEX `addresses_regionId_idx` ON `addresses`(`regionId`);
ALTER TABLE `completed_projects` ADD COLUMN `regionId` VARCHAR(191) NULL;
CREATE INDEX `completed_projects_regionId_idx` ON `completed_projects`(`regionId`);
ALTER TABLE `service_requests` ADD COLUMN `regionId` VARCHAR(191) NULL;
CREATE INDEX `service_requests_regionId_idx` ON `service_requests`(`regionId`);
ALTER TABLE `maintenance_subscriptions` ADD COLUMN `regionId` VARCHAR(191) NULL;
CREATE INDEX `maintenance_subscriptions_regionId_idx` ON `maintenance_subscriptions`(`regionId`);

ALTER TABLE `sections` ADD CONSTRAINT `sections_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `trader_profiles` ADD CONSTRAINT `trader_profiles_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `addresses` ADD CONSTRAINT `addresses_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `completed_projects` ADD CONSTRAINT `completed_projects_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `service_requests` ADD CONSTRAINT `service_requests_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `maintenance_subscriptions` ADD CONSTRAINT `maintenance_subscriptions_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- ===========================================================================
-- Backfill
-- ===========================================================================

-- Commercial config per country (phone rule, payment methods). Values = the code defaults.
UPDATE `geo_countries` SET `mobilePattern` = '^1[0125]\\d{8}$', `phoneMinLength` = 10, `phoneMaxLength` = 10, `paymentMethods` = JSON_ARRAY('BANK_TRANSFER') WHERE `code` = 'EG' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^5\\d{8}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'SA' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^5[024568]\\d{7}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'AE' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[569]\\d{7}$', `phoneMinLength` = 8, `phoneMaxLength` = 8, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'KW' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[3567]\\d{7}$', `phoneMinLength` = 8, `phoneMaxLength` = 8, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'QA' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[36]\\d{7}$', `phoneMinLength` = 8, `phoneMaxLength` = 8, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'BH' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[79]\\d{7}$', `phoneMinLength` = 8, `phoneMaxLength` = 8, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'OM' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^7[789]\\d{7}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'JO' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^7\\d{9}$', `phoneMinLength` = 10, `phoneMaxLength` = 10, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'IQ' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^(3\\d{6}|7[0-9]\\d{6}|81\\d{6})$', `phoneMinLength` = 7, `phoneMaxLength` = 8, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'LB' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^5[69]\\d{7}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'PS' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^9\\d{8}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'SY' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^7\\d{8}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'YE' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^9[1-5]\\d{7}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'LY' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[2459]\\d{7}$', `phoneMinLength` = 8, `phoneMaxLength` = 8, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'TN' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[567]\\d{8}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'DZ' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[67]\\d{8}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'MA' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[19]\\d{8}$', `phoneMinLength` = 9, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'SD' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[234]\\d{7}$', `phoneMinLength` = 8, `phoneMaxLength` = 8, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'MR' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[67]\\d{7,8}$', `phoneMinLength` = 8, `phoneMaxLength` = 9, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'SO' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^77\\d{6}$', `phoneMinLength` = 8, `phoneMaxLength` = 8, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'DJ' AND `mobilePattern` IS NULL;
UPDATE `geo_countries` SET `mobilePattern` = '^[34]\\d{6}$', `phoneMinLength` = 7, `phoneMaxLength` = 7, `paymentMethods` = JSON_ARRAY() WHERE `code` = 'KM' AND `mobilePattern` IS NULL;

-- Egypt governorate centres (same points as the legacy Sections seed).
UPDATE `regions` SET `latitude` = 30.0444, `longitude` = 31.2357 WHERE `countryCode` = 'EG' AND `nameEn` = 'Cairo' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 30.0131, `longitude` = 31.2089 WHERE `countryCode` = 'EG' AND `nameEn` = 'Giza' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 31.2001, `longitude` = 29.9187 WHERE `countryCode` = 'EG' AND `nameEn` = 'Alexandria' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 31.0409, `longitude` = 31.3785 WHERE `countryCode` = 'EG' AND `nameEn` = 'Dakahlia' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 27.2574, `longitude` = 33.8129 WHERE `countryCode` = 'EG' AND `nameEn` = 'Red Sea' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 30.47, `longitude` = 30.1869 WHERE `countryCode` = 'EG' AND `nameEn` = 'Beheira' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 29.3084, `longitude` = 30.8441 WHERE `countryCode` = 'EG' AND `nameEn` = 'Faiyum' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 30.8753, `longitude` = 31.0335 WHERE `countryCode` = 'EG' AND `nameEn` = 'Gharbia' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 30.5965, `longitude` = 32.2715 WHERE `countryCode` = 'EG' AND `nameEn` = 'Ismailia' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 30.4693, `longitude` = 30.9314 WHERE `countryCode` = 'EG' AND `nameEn` = 'Monufia' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 28.1096, `longitude` = 30.7503 WHERE `countryCode` = 'EG' AND `nameEn` = 'Minya' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 30.1769, `longitude` = 31.2067 WHERE `countryCode` = 'EG' AND `nameEn` = 'Qalyubia' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 25.451, `longitude` = 28.8624 WHERE `countryCode` = 'EG' AND `nameEn` = 'New Valley' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 29.9668, `longitude` = 32.5498 WHERE `countryCode` = 'EG' AND `nameEn` = 'Suez' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 24.0889, `longitude` = 32.8998 WHERE `countryCode` = 'EG' AND `nameEn` = 'Aswan' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 27.1783, `longitude` = 31.1859 WHERE `countryCode` = 'EG' AND `nameEn` = 'Asyut' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 29.0661, `longitude` = 31.0994 WHERE `countryCode` = 'EG' AND `nameEn` = 'Beni Suef' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 31.2653, `longitude` = 32.3019 WHERE `countryCode` = 'EG' AND `nameEn` = 'Port Said' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 31.4167, `longitude` = 31.8144 WHERE `countryCode` = 'EG' AND `nameEn` = 'Damietta' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 30.5877, `longitude` = 31.5022 WHERE `countryCode` = 'EG' AND `nameEn` = 'Sharqia' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 28.5089, `longitude` = 33.963 WHERE `countryCode` = 'EG' AND `nameEn` = 'South Sinai' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 31.307, `longitude` = 30.803 WHERE `countryCode` = 'EG' AND `nameEn` = 'Kafr El Sheikh' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 31.3525, `longitude` = 27.2374 WHERE `countryCode` = 'EG' AND `nameEn` = 'Matrouh' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 25.6872, `longitude` = 32.6396 WHERE `countryCode` = 'EG' AND `nameEn` = 'Luxor' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 26.1644, `longitude` = 32.7267 WHERE `countryCode` = 'EG' AND `nameEn` = 'Qena' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 31.1326, `longitude` = 33.8033 WHERE `countryCode` = 'EG' AND `nameEn` = 'North Sinai' AND `latitude` IS NULL;
UPDATE `regions` SET `latitude` = 26.5569, `longitude` = 31.6948 WHERE `countryCode` = 'EG' AND `nameEn` = 'Sohag' AND `latitude` IS NULL;

-- Matching table: every spelling of a region (exact names + aliases from
-- backend/src/geo/region-match.ts). Dropped at the end of this migration.
CREATE TABLE `_geo_region_alias` (
    `countryCode` CHAR(2) NOT NULL,
    `alias` VARCHAR(191) NOT NULL,
    `regionId` VARCHAR(191) NOT NULL,
    PRIMARY KEY (`countryCode`, `alias`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO `_geo_region_alias` (`countryCode`, `alias`, `regionId`)
SELECT `countryCode`, `nameEn`, `id` FROM `regions`;
INSERT IGNORE INTO `_geo_region_alias` (`countryCode`, `alias`, `regionId`)
SELECT `countryCode`, `nameAr`, `id` FROM `regions`;
INSERT IGNORE INTO `_geo_region_alias` (`countryCode`, `alias`, `regionId`)
SELECT a.cc, a.alias, r.`id` FROM (
    SELECT 'EG' AS cc, 'Cairo' AS nameEn, 'Al Qahirah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Cairo' AS nameEn, 'El Qahera' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Giza' AS nameEn, 'El Giza' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Giza' AS nameEn, 'Al Jizah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Alexandria' AS nameEn, 'Alex' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Alexandria' AS nameEn, 'Al Iskandariyah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Alexandria' AS nameEn, 'الاسكندرية' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Alexandria' AS nameEn, 'اسكندرية' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Qalyubia' AS nameEn, 'Qaliubiya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Qalyubia' AS nameEn, 'Qalyubiya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Qalyubia' AS nameEn, 'Kalyoubia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Qalyubia' AS nameEn, 'Al Qalyubiyah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Sharqia' AS nameEn, 'Sharkia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Sharqia' AS nameEn, 'Sharqiya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Sharqia' AS nameEn, 'El Sharkia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Sharqia' AS nameEn, 'Al Sharqia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Sharqia' AS nameEn, 'Ash Sharqiyah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Dakahlia' AS nameEn, 'Dakahleya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Dakahlia' AS nameEn, 'Daqahlia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Dakahlia' AS nameEn, 'Ad Daqahliyah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Dakahlia' AS nameEn, 'Mansoura' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Gharbia' AS nameEn, 'Gharbeya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Gharbia' AS nameEn, 'Al Gharbiyah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Monufia' AS nameEn, 'Menofia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Monufia' AS nameEn, 'Menoufia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Monufia' AS nameEn, 'Minufiya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Monufia' AS nameEn, 'Al Minufiyah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Monufia' AS nameEn, 'Monofia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Beheira' AS nameEn, 'Behera' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Beheira' AS nameEn, 'Buhayrah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Beheira' AS nameEn, 'El Beheira' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Kafr El Sheikh' AS nameEn, 'Kafr Elsheikh' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Kafr El Sheikh' AS nameEn, 'Kafr el-Sheikh' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Kafr El Sheikh' AS nameEn, 'Kafr Al Shaykh' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Damietta' AS nameEn, 'Dumyat' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Port Said' AS nameEn, 'Portsaid' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Port Said' AS nameEn, 'Bur Said' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Port Said' AS nameEn, 'بور سعيد' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Ismailia' AS nameEn, 'Ismailiya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Ismailia' AS nameEn, 'Al Ismailiyah' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Ismailia' AS nameEn, 'الاسماعيلية' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Suez' AS nameEn, 'El Suweis' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Suez' AS nameEn, 'As Suways' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Faiyum' AS nameEn, 'Fayoum' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Faiyum' AS nameEn, 'Fayum' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Faiyum' AS nameEn, 'El Fayoum' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Faiyum' AS nameEn, 'Al Fayyum' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Beni Suef' AS nameEn, 'Bani Suef' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Beni Suef' AS nameEn, 'Beni Sweif' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Beni Suef' AS nameEn, 'Bani Swaif' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Minya' AS nameEn, 'El Minya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Minya' AS nameEn, 'Menia' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Minya' AS nameEn, 'Al Minya' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Asyut' AS nameEn, 'Assiut' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Asyut' AS nameEn, 'Asiut' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Asyut' AS nameEn, 'Assiout' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Asyut' AS nameEn, 'اسيوط' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Sohag' AS nameEn, 'Suhag' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Sohag' AS nameEn, 'Sohaj' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Sohag' AS nameEn, 'Suhaj' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Qena' AS nameEn, 'Kena' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Qena' AS nameEn, 'Qina' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Luxor' AS nameEn, 'Al Uqsur' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Luxor' AS nameEn, 'الاقصر' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Aswan' AS nameEn, 'Assuan' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Aswan' AS nameEn, 'اسوان' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Red Sea' AS nameEn, 'Al Bahr Al Ahmar' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Red Sea' AS nameEn, 'Hurghada' AS alias
    UNION ALL SELECT 'EG' AS cc, 'New Valley' AS nameEn, 'Al Wadi Al Jadid' AS alias
    UNION ALL SELECT 'EG' AS cc, 'New Valley' AS nameEn, 'El Wadi El Gedid' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Matrouh' AS nameEn, 'Matruh' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Matrouh' AS nameEn, 'Marsa Matrouh' AS alias
    UNION ALL SELECT 'EG' AS cc, 'Matrouh' AS nameEn, 'Mersa Matruh' AS alias
    UNION ALL SELECT 'EG' AS cc, 'North Sinai' AS nameEn, 'Shamal Sina' AS alias
    UNION ALL SELECT 'EG' AS cc, 'North Sinai' AS nameEn, 'N. Sinai' AS alias
    UNION ALL SELECT 'EG' AS cc, 'South Sinai' AS nameEn, 'Janub Sina' AS alias
    UNION ALL SELECT 'EG' AS cc, 'South Sinai' AS nameEn, 'S. Sinai' AS alias
) a JOIN `regions` r ON r.`countryCode` = a.cc AND r.`nameEn` = a.nameEn;

-- Sections → regions (Arabic name first, then English), one section per region.
CREATE TABLE `_geo_section_region` (
    `sectionId` VARCHAR(191) NOT NULL,
    `regionId` VARCHAR(191) NOT NULL,
    PRIMARY KEY (`sectionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO `_geo_section_region` (`sectionId`, `regionId`)
SELECT s.`id`, a.`regionId`
FROM `sections` s
JOIN `countries` sc ON sc.`id` = s.`countryId`
JOIN `_geo_region_alias` a ON a.`countryCode` = sc.`code` AND a.`alias` = TRIM(s.`nameAr`)
WHERE s.`nameAr` IS NOT NULL;

INSERT IGNORE INTO `_geo_section_region` (`sectionId`, `regionId`)
SELECT s.`id`, a.`regionId`
FROM `sections` s
JOIN `countries` sc ON sc.`id` = s.`countryId`
JOIN `_geo_region_alias` a ON a.`countryCode` = sc.`code` AND a.`alias` = TRIM(s.`name`);

-- Two sections naming the same region: keep the oldest id (lowest), leave the
-- other unlinked for the admin to resolve (GET /admin/geo/legacy-sections).
DELETE m1 FROM `_geo_section_region` m1
JOIN `_geo_section_region` m2 ON m1.`regionId` = m2.`regionId` AND m1.`sectionId` > m2.`sectionId`;

UPDATE `sections` s
JOIN `_geo_section_region` m ON m.`sectionId` = s.`id`
SET s.`regionId` = m.`regionId`
WHERE s.`regionId` IS NULL;

-- The region takes the zone's coordinates (what distances were computed
-- from) and its store flag.
UPDATE `regions` r
JOIN `sections` s ON s.`regionId` = r.`id`
SET r.`latitude` = s.`latitude`, r.`longitude` = s.`longitude`, r.`ordersEnabled` = s.`ordersEnabled`;

-- Legacy governorate texts → regionId. (quote_requests is being archived: skipped.)
UPDATE `addresses` t
JOIN `_geo_region_alias` a ON a.`countryCode` = CASE WHEN t.`country` IN ('Egypt', 'EG', 'مصر') THEN 'EG' ELSE '' END AND a.`alias` = TRIM(t.`governorate`)
SET t.`regionId` = a.`regionId`
WHERE t.`regionId` IS NULL AND t.`governorate` IS NOT NULL AND TRIM(t.`governorate`) <> '';
UPDATE `trader_profiles` t
JOIN `_geo_region_alias` a ON a.`countryCode` = t.`countryCode` AND a.`alias` = TRIM(t.`governorate`)
SET t.`regionId` = a.`regionId`
WHERE t.`regionId` IS NULL AND t.`governorate` IS NOT NULL AND TRIM(t.`governorate`) <> '';
UPDATE `completed_projects` t
JOIN `_geo_region_alias` a ON a.`countryCode` = 'EG' AND a.`alias` = TRIM(t.`governorate`)
SET t.`regionId` = a.`regionId`
WHERE t.`regionId` IS NULL AND t.`governorate` IS NOT NULL AND TRIM(t.`governorate`) <> '';
UPDATE `maintenance_subscriptions` t
JOIN `_geo_region_alias` a ON a.`countryCode` = 'EG' AND a.`alias` = TRIM(t.`governorate`)
SET t.`regionId` = a.`regionId`
WHERE t.`regionId` IS NULL AND t.`governorate` IS NOT NULL AND TRIM(t.`governorate`) <> '';

UPDATE `service_requests` t
JOIN `sections` s ON s.`id` = t.`sectionId`
SET t.`regionId` = s.`regionId`
WHERE t.`regionId` IS NULL AND s.`regionId` IS NOT NULL;
UPDATE `service_requests` t
JOIN `_geo_region_alias` a ON a.`countryCode` = 'EG' AND a.`alias` = TRIM(t.`governorate`)
SET t.`regionId` = a.`regionId`
WHERE t.`regionId` IS NULL AND t.`governorate` IS NOT NULL AND TRIM(t.`governorate`) <> '';

DROP TABLE `_geo_section_region`;
DROP TABLE `_geo_region_alias`;
