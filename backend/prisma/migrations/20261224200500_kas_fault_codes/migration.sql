-- The first codes of the library: the 26 «التنبيهات والأعطال» of the KAS control cards, from the
-- poster of their maker (Egytronix) that the owner supplied on 2026-12-24 and asked to publish.
-- `seg` is the bars that light up on the seven-segment display (A top, B and C right, D bottom,
-- E and F left, G middle). Meanings are the poster's own words with their spelling corrected; causes
-- and steps stay empty until the maker or a verified technician gives them (docs/FAULT_CODES.md).
-- Only adds rows, and only where they do not exist: an admin's own work is never touched.

INSERT INTO `fault_code_brands` (`id`, `slug`, `name`, `nameAr`, `kind`, `createdAt`, `updatedAt`)
SELECT UUID(), 'kas', 'KAS', 'كاس', 'CONTROL', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT `slug` FROM `fault_code_brands`) `b` WHERE `b`.`slug` = 'kas');

INSERT INTO `fault_code_models` (`id`, `brandId`, `slug`, `name`, `nameAr`, `createdAt`, `updatedAt`)
SELECT UUID(), `b`.`id`, 'control-card', 'control card', 'كارت كاس', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `fault_code_brands` `b`
WHERE `b`.`slug` = 'kas'
  AND NOT EXISTS (SELECT 1 FROM (SELECT `brandId`, `slug` FROM `fault_code_models`) `m` WHERE `m`.`brandId` = `b`.`id` AND `m`.`slug` = 'control-card');

INSERT INTO `fault_codes`
    (`id`, `modelId`, `code`, `codeSlug`, `meaningAr`, `meaningEn`, `segments`, `displayNoteAr`, `displayNoteEn`, `topic`, `guideSlugs`, `relatedCategoryIds`,
     `sourceType`, `sourceNote`, `status`, `reviewedAt`, `createdById`, `createdAt`, `updatedAt`)
SELECT UUID(), `m`.`id`, `c`.`code`, `c`.`code`, `c`.`ar`, `c`.`en`, `c`.`seg`, `c`.`noteAr`, `c`.`noteEn`, `c`.`topic`, CAST(`c`.`guides` AS JSON),
    (SELECT JSON_ARRAYAGG(`k`.`id`) FROM `categories` `k` WHERE FIND_IN_SET(`k`.`slug` COLLATE utf8mb4_unicode_ci, `c`.`cats` COLLATE utf8mb4_unicode_ci) > 0),
    'MANUFACTURER_MANUAL', 'ملصق «التنبيهات والأعطال» من Egytronix لكروت كاس، الأكواد 01 إلى 26', 'REVIEWED', CURRENT_TIMESTAMP(3), 'seed:kas-poster', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM (
    SELECT '01' AS `code`, 'استوب الكابينة مفتوح' AS `ar`, 'Cabin safety stop open' AS `en`, 'ABF' AS `seg`, NULL AS `noteAr`, NULL AS `noteEn`, 'SAFETY' AS `topic`, '["المصعد-لا-يتحرك", "دوائر-الجهد"]' AS `guides`, 'cabin-accessories,call-stations-and-cops' AS `cats`
    UNION ALL SELECT '02', 'الباب مفتوح', 'Door open', NULL, 'رقم الدور يظهر ويختفي', 'The floor number flashes', 'SAFETY', '["أبواب-المصعد-لا-تغلق", "أبواب-المصعد"]', 'door-parts,door-locks-and-cams'
    UNION ALL SELECT '03', 'الكالون مفتوح أثناء الحركة', 'Door lock open during movement', 'G', NULL, NULL, 'SAFETY', '["أقفال-الأبواب", "أبواب-المصعد"]', 'door-locks-and-cams'
    UNION ALL SELECT '04', 'غياب فازة', 'Phase lost', 'A', NULL, NULL, 'POWER', '["الفاز-سيكونز"]', 'relays,circuit-breakers'
    UNION ALL SELECT '05', 'فتح نهاية الصعود أثناء النزول', 'Up limit open while moving down', 'BFG', NULL, NULL, 'TRAVEL', '["حساسات-المصعد"]', 'limit-switches'
    UNION ALL SELECT '06', 'فتح نهاية النزول أثناء الصعود', 'Down limit open while moving up', 'CEG', NULL, NULL, 'TRAVEL', '["حساسات-المصعد"]', 'limit-switches'
    UNION ALL SELECT '07', 'انقضاء زمن السريع', 'Fast timer finished', 'B', NULL, NULL, 'TRAVEL', '["حساسات-المصعد", "محرك-المصعد"]', 'magnetic-switches'
    UNION ALL SELECT '08', 'انقضاء زمن البطيء', 'Slow timer finished', 'C', NULL, NULL, 'TRAVEL', '["حساسات-المصعد", "محرك-المصعد"]', 'magnetic-switches'
    UNION ALL SELECT '09', 'خطأ في دائرة الكالون، ويظهر عند انتهاء تايمر الكامة', 'Lock safety error, shown when the cam timer ends', 'D', NULL, NULL, 'SAFETY', '["أقفال-الأبواب", "الكامة"]', 'door-locks-and-cams'
    UNION ALL SELECT '10', 'انقضاء محاولات الكامة', 'Cam attempts finished', 'CDEG', NULL, NULL, 'SAFETY', '["الكامة", "أقفال-الأبواب"]', 'door-locks-and-cams'
    UNION ALL SELECT '11', 'انقضاء زمن تسقيط الطلبات', 'Timer for dropping the calls finished', 'E', NULL, NULL, 'NOTICE', '["المصعد-لا-يتحرك", "لوحة-الطلبات"]', 'call-stations-and-cops,push-buttons-and-indicators'
    UNION ALL SELECT '12', 'انقضاء زمن التشغيل بالساعات', 'Operating hours timer (life timer) finished', 'BEG', NULL, NULL, 'NOTICE', '["اشتراطات-الصيانة"]', ''
    UNION ALL SELECT '13', 'الكارت يعمل في حالة الطوارئ', 'Emergency mode', 'CFG', NULL, NULL, 'NOTICE', '["كارتة-التشغيل"]', 'emergency-rescue-devices,batteries'
    UNION ALL SELECT '14', 'نهاية الصعود والهبوط مفتوحة', 'Up and down limits are open', 'BF', NULL, NULL, 'TRAVEL', '["حساسات-المصعد"]', 'limit-switches'
    UNION ALL SELECT '15', 'ارتفاع درجة حرارة الماكينة', 'Machine overheated', 'ACEG', NULL, NULL, 'POWER', '["محرك-المصعد"]', ''
    UNION ALL SELECT '16', 'مشكلة في أمان الكالون', 'Door lock safety problem', 'AG', NULL, NULL, 'SAFETY', '["أقفال-الأبواب"]', 'door-locks-and-cams'
    UNION ALL SELECT '17', 'مشكلة في أمان الشوكة', 'Door fork safety problem', 'DG', NULL, NULL, 'SAFETY', '["أقفال-الأبواب", "أبواب-المصعد"]', 'door-locks-and-cams'
    UNION ALL SELECT '18', 'كامل العدد (VIP)', 'Full load, VIP', 'CF', NULL, NULL, 'NOTICE', '[]', ''
    UNION ALL SELECT '19', 'حمولة زائدة', 'Overload', 'BE', NULL, NULL, 'NOTICE', '[]', 'cabin-accessories'
    UNION ALL SELECT '20', 'تيار زائد على الماكينة أثناء الحركة', 'Main machine over current', 'AD', NULL, NULL, 'POWER', '["الأوفرلود", "محرك-المصعد"]', 'overload-relays,contactors'
    UNION ALL SELECT '21', 'تسجيل نفس الدور المتوقف عليه المصعد', 'The floor the lift is stopped at was registered', 'ABEF', NULL, NULL, 'NOTICE', '["لوحة-الطلبات"]', 'push-buttons-and-indicators,call-stations-and-cops'
    UNION ALL SELECT '22', 'المصعد في حالة الصيانة', 'Maintenance mode', 'ABCEF', NULL, NULL, 'NOTICE', '["كارتة-التشغيل"]', ''
    UNION ALL SELECT '23', 'المصعد في حالة الحريق', 'Fireman mode', 'AEFG', NULL, NULL, 'NOTICE', '["كارتة-التشغيل"]', ''
    UNION ALL SELECT '24', 'استوب كارت الكابينة مفتوح', 'Cabin card stop open', 'BCEF', NULL, NULL, 'SAFETY', '["كارتة-التشغيل", "دوائر-الجهد"]', 'control-cards,travelling-cables'
    UNION ALL SELECT '25', 'الدوبليكس غير متصل', 'Duplex cards are not connected together', 'EFG', NULL, NULL, 'LINK', '["كارتة-التشغيل"]', 'control-cards'
    UNION ALL SELECT '26', 'كارت التحكم غير متصل بكارت الكابينة', 'Main card is not connected to the cabin card', 'ABCF', NULL, NULL, 'LINK', '["كارتة-التشغيل", "لوحة-الطلبات"]', 'travelling-cables,control-cards'
) `c`
JOIN `fault_code_brands` `b` ON `b`.`slug` = 'kas'
JOIN `fault_code_models` `m` ON `m`.`brandId` = `b`.`id` AND `m`.`slug` = 'control-card'
WHERE NOT EXISTS (
    SELECT 1 FROM (SELECT `modelId`, `codeSlug` FROM `fault_codes`) `x`
    WHERE `x`.`modelId` = `m`.`id` AND `x`.`codeSlug` COLLATE utf8mb4_unicode_ci = `c`.`code` COLLATE utf8mb4_unicode_ci
);
