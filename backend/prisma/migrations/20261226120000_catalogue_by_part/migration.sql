-- The catalogue divided the way a lift is: by the place a part sits in, then by the part (owner, 2026-12-26).
--
-- Shelves keep their rows wherever they still hold the same goods, only renamed or moved under their place, so requests,
-- traders' interests, materials patterns and fault codes go on pointing at them. Nothing is deleted: the two shelves left
-- empty are switched off, and every product that changes shelf leaves a line in activity_logs with both shelves, which is
-- also the way back. The site answers the old addresses with a redirect (frontend-client/content/categories/moved.ts).
--
-- Runs again safely, and does nothing where this catalogue is not loaded: prisma/catalogue-by-part.ts runs it after a seed.

-- 1. The places
UPDATE `categories` `c` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' SET `c`.`name` = 'Machine Room', `c`.`nameAr` = 'غرفة الماكينة', `c`.`order` = 1, `c`.`parentId` = NULL, `c`.`image` = 'https://montralift.com/images/categories/machines-and-traction.webp?v=1', `c`.`updatedAt` = CURRENT_TIMESTAMP(3) WHERE `c`.`slug` = 'machines-and-traction';
UPDATE `categories` `c` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' SET `c`.`name` = 'Control Panel', `c`.`nameAr` = 'لوحة التحكم', `c`.`order` = 2, `c`.`parentId` = NULL, `c`.`image` = 'https://montralift.com/images/categories/control-systems.webp?v=1', `c`.`updatedAt` = CURRENT_TIMESTAMP(3) WHERE `c`.`slug` = 'control-systems';
UPDATE `categories` `c` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' SET `c`.`name` = 'Doors', `c`.`nameAr` = 'الأبواب', `c`.`order` = 3, `c`.`parentId` = NULL, `c`.`image` = 'https://montralift.com/images/categories/doors.webp?v=1', `c`.`updatedAt` = CURRENT_TIMESTAMP(3) WHERE `c`.`slug` = 'doors';
UPDATE `categories` `c` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' SET `c`.`name` = 'Cabin & Calls', `c`.`nameAr` = 'الكابينة والطلبات', `c`.`order` = 4, `c`.`parentId` = NULL, `c`.`image` = 'https://montralift.com/images/categories/cabins-and-fixtures.webp?v=1', `c`.`updatedAt` = CURRENT_TIMESTAMP(3) WHERE `c`.`slug` = 'cabins-and-fixtures';
UPDATE `categories` `c` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' SET `c`.`name` = 'Shaft & Pit', `c`.`nameAr` = 'البئر والحفرة', `c`.`order` = 5, `c`.`parentId` = NULL, `c`.`image` = 'https://montralift.com/images/categories/rails-and-frame.webp?v=1', `c`.`updatedAt` = CURRENT_TIMESTAMP(3) WHERE `c`.`slug` = 'rails-and-frame';
UPDATE `categories` `c` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' SET `c`.`name` = 'Cables & Installation', `c`.`nameAr` = 'الكابلات والتركيب', `c`.`order` = 6, `c`.`parentId` = NULL, `c`.`image` = 'https://montralift.com/images/categories/cables-and-wiring.webp?v=1', `c`.`updatedAt` = CURRENT_TIMESTAMP(3) WHERE `c`.`slug` = 'cables-and-wiring';
INSERT INTO `categories` (`id`, `name`, `nameAr`, `slug`, `image`, `isActive`, `order`, `createdAt`, `updatedAt`)
SELECT UUID(), 'Complete Lifts', 'مصاعد كاملة', 'complete-lifts', 'https://montralift.com/images/categories/complete-lifts.webp?v=1', true, 7, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `categories` `h` LEFT JOIN `categories` `x` ON `x`.`slug` = 'complete-lifts'
WHERE `h`.`slug` = 'home-lifts' AND `x`.`id` IS NULL;

-- 2. Shelves with a truer name keep their row
UPDATE `categories` `c` LEFT JOIN `categories` `x` ON `x`.`slug` = 'door-locks' SET `c`.`slug` = 'door-locks' WHERE `c`.`slug` = 'door-locks-and-cams' AND `x`.`id` IS NULL;
UPDATE `categories` `c` LEFT JOIN `categories` `x` ON `x`.`slug` = 'batteries-and-chargers' SET `c`.`slug` = 'batteries-and-chargers' WHERE `c`.`slug` = 'batteries' AND `x`.`id` IS NULL;
UPDATE `categories` `c` LEFT JOIN `categories` `x` ON `x`.`slug` = 'transformers-and-bridges' SET `c`.`slug` = 'transformers-and-bridges' WHERE `c`.`slug` = 'transformers-and-chargers' AND `x`.`id` IS NULL;
UPDATE `categories` `c` LEFT JOIN `categories` `x` ON `x`.`slug` = 'car-operating-panels' SET `c`.`slug` = 'car-operating-panels' WHERE `c`.`slug` = 'call-stations-and-cops' AND `x`.`id` IS NULL;

-- 3. New shelves, under their place
INSERT INTO `categories` (`id`, `name`, `nameAr`, `slug`, `parentId`, `isActive`, `order`, `createdAt`, `updatedAt`)
SELECT UUID(), 'Phase Protection', 'حماية الفازات', 'phase-protection', `p`.`id`, true, 0, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `categories` `p` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' LEFT JOIN `categories` `x` ON `x`.`slug` = 'phase-protection'
WHERE `p`.`slug` = 'control-systems' AND `x`.`id` IS NULL;
INSERT INTO `categories` (`id`, `name`, `nameAr`, `slug`, `parentId`, `isActive`, `order`, `createdAt`, `updatedAt`)
SELECT UUID(), 'Door Cams', 'كامات الأبواب', 'door-cams', `p`.`id`, true, 0, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `categories` `p` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' LEFT JOIN `categories` `x` ON `x`.`slug` = 'door-cams'
WHERE `p`.`slug` = 'doors' AND `x`.`id` IS NULL;
INSERT INTO `categories` (`id`, `name`, `nameAr`, `slug`, `parentId`, `isActive`, `order`, `createdAt`, `updatedAt`)
SELECT UUID(), 'Door Closers', 'طلمبات الأبواب', 'door-closers', `p`.`id`, true, 0, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `categories` `p` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' LEFT JOIN `categories` `x` ON `x`.`slug` = 'door-closers'
WHERE `p`.`slug` = 'doors' AND `x`.`id` IS NULL;
INSERT INTO `categories` (`id`, `name`, `nameAr`, `slug`, `parentId`, `isActive`, `order`, `createdAt`, `updatedAt`)
SELECT UUID(), 'Hall Call Stations', 'طلبات الأدوار', 'hall-call-stations', `p`.`id`, true, 0, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `categories` `p` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' LEFT JOIN `categories` `x` ON `x`.`slug` = 'hall-call-stations'
WHERE `p`.`slug` = 'cabins-and-fixtures' AND `x`.`id` IS NULL;
INSERT INTO `categories` (`id`, `name`, `nameAr`, `slug`, `parentId`, `isActive`, `order`, `createdAt`, `updatedAt`)
SELECT UUID(), 'Buffers & Pit', 'صدادات الحفرة', 'buffers-and-pit', `p`.`id`, true, 0, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `categories` `p` JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction' LEFT JOIN `categories` `x` ON `x`.`slug` = 'buffers-and-pit'
WHERE `p`.`slug` = 'rails-and-frame' AND `x`.`id` IS NULL;

-- 4. Every shelf under its place, in the order a technician walks it, with its own picture
UPDATE `categories` `c`
JOIN (SELECT 'geared-machines' AS `slug`, 'Geared Machines' AS `name`, 'ماكينات جير' AS `nameAr`, 1 AS `place`
    UNION ALL SELECT 'gearless-machines', 'Gearless Machines', 'ماكينات جيرلس', 2
    UNION ALL SELECT 'sheaves-and-pulleys', 'Sheaves & Pulleys', 'طارات وبكر', 3
    UNION ALL SELECT 'steel-wire-ropes', 'Steel Wire Ropes', 'حبال صلب', 4
    UNION ALL SELECT 'rope-attachments', 'Rope Attachments', 'شدادات وكلبسات الحبال', 5
    UNION ALL SELECT 'governors-and-safety-gear', 'Governors & Safety Gear', 'منظم السرعة والباراشوت', 6
    UNION ALL SELECT 'oils-and-lubricants', 'Oils & Machine Accessories', 'زيوت وملحقات الماكينة', 7) `n` ON `n`.`slug` COLLATE utf8mb4_unicode_ci = `c`.`slug` COLLATE utf8mb4_unicode_ci
JOIN `categories` `p` ON `p`.`slug` = 'machines-and-traction'
JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction'
SET `c`.`parentId` = `p`.`id`, `c`.`name` = `n`.`name`, `c`.`nameAr` = `n`.`nameAr`, `c`.`order` = `n`.`place`,
    `c`.`image` = CONCAT('https://montralift.com/images/categories/', `c`.`slug`, '.webp?v=1'), `c`.`updatedAt` = CURRENT_TIMESTAMP(3);
UPDATE `categories` `c`
JOIN (SELECT 'control-panels' AS `slug`, 'Control Panels' AS `name`, 'لوحات كنترول' AS `nameAr`, 1 AS `place`
    UNION ALL SELECT 'control-cards', 'Control Cards', 'كروت تحكم', 2
    UNION ALL SELECT 'inverters-and-drives', 'Inverters & Drives', 'انفرترات', 3
    UNION ALL SELECT 'contactors', 'Contactors', 'كونتاكتورات', 4
    UNION ALL SELECT 'circuit-breakers', 'Circuit Breakers', 'قواطع تيار', 5
    UNION ALL SELECT 'overload-relays', 'Overload Relays', 'أوفرلود حراري', 6
    UNION ALL SELECT 'relays', 'Relays', 'ريليهات', 7
    UNION ALL SELECT 'phase-protection', 'Phase Protection', 'حماية الفازات', 8
    UNION ALL SELECT 'transformers-and-bridges', 'Transformers & Bridges', 'محولات وبريدج', 9
    UNION ALL SELECT 'emergency-rescue-devices', 'Emergency Rescue Devices', 'أجهزة الطوارئ والإنقاذ', 10
    UNION ALL SELECT 'batteries-and-chargers', 'Batteries & Chargers', 'بطاريات وشواحن', 11) `n` ON `n`.`slug` COLLATE utf8mb4_unicode_ci = `c`.`slug` COLLATE utf8mb4_unicode_ci
JOIN `categories` `p` ON `p`.`slug` = 'control-systems'
JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction'
SET `c`.`parentId` = `p`.`id`, `c`.`name` = `n`.`name`, `c`.`nameAr` = `n`.`nameAr`, `c`.`order` = `n`.`place`,
    `c`.`image` = CONCAT('https://montralift.com/images/categories/', `c`.`slug`, '.webp?v=1'), `c`.`updatedAt` = CURRENT_TIMESTAMP(3);
UPDATE `categories` `c`
JOIN (SELECT 'semi-automatic-doors' AS `slug`, 'Semi-Automatic Doors' AS `name`, 'أبواب نصف أوتوماتيك' AS `nameAr`, 1 AS `place`
    UNION ALL SELECT 'automatic-doors', 'Automatic Doors', 'أبواب أوتوماتيك', 2
    UNION ALL SELECT 'folding-doors', 'Folding Doors', 'أبواب فولدنج', 3
    UNION ALL SELECT 'door-locks', 'Door Locks', 'كوالين الأبواب', 4
    UNION ALL SELECT 'door-cams', 'Door Cams', 'كامات الأبواب', 5
    UNION ALL SELECT 'door-closers', 'Door Closers', 'طلمبات الأبواب', 6
    UNION ALL SELECT 'photocells-and-light-curtains', 'Photocells & Light Curtains', 'فوتوسيل وستائر ضوئية', 7
    UNION ALL SELECT 'door-parts', 'Door Parts', 'قطع غيار الأبواب', 8) `n` ON `n`.`slug` COLLATE utf8mb4_unicode_ci = `c`.`slug` COLLATE utf8mb4_unicode_ci
JOIN `categories` `p` ON `p`.`slug` = 'doors'
JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction'
SET `c`.`parentId` = `p`.`id`, `c`.`name` = `n`.`name`, `c`.`nameAr` = `n`.`nameAr`, `c`.`order` = `n`.`place`,
    `c`.`image` = CONCAT('https://montralift.com/images/categories/', `c`.`slug`, '.webp?v=1'), `c`.`updatedAt` = CURRENT_TIMESTAMP(3);
UPDATE `categories` `c`
JOIN (SELECT 'car-operating-panels' AS `slug`, 'Car Operating Panels' AS `name`, 'بوتونيرات الكابينة' AS `nameAr`, 1 AS `place`
    UNION ALL SELECT 'hall-call-stations', 'Hall Call Stations', 'طلبات الأدوار', 2
    UNION ALL SELECT 'push-buttons-and-indicators', 'Push Buttons & Indicators', 'أزرار ومبينات', 3
    UNION ALL SELECT 'access-control', 'Access Control', 'التحكم بالدخول', 4
    UNION ALL SELECT 'cabin-accessories', 'Cabin Accessories', 'ملحقات الكابينة', 5) `n` ON `n`.`slug` COLLATE utf8mb4_unicode_ci = `c`.`slug` COLLATE utf8mb4_unicode_ci
JOIN `categories` `p` ON `p`.`slug` = 'cabins-and-fixtures'
JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction'
SET `c`.`parentId` = `p`.`id`, `c`.`name` = `n`.`name`, `c`.`nameAr` = `n`.`nameAr`, `c`.`order` = `n`.`place`,
    `c`.`image` = CONCAT('https://montralift.com/images/categories/', `c`.`slug`, '.webp?v=1'), `c`.`updatedAt` = CURRENT_TIMESTAMP(3);
UPDATE `categories` `c`
JOIN (SELECT 'guide-rails' AS `slug`, 'Guide Rails' AS `name`, 'الدلائل' AS `nameAr`, 1 AS `place`
    UNION ALL SELECT 'rail-brackets-and-fishplates', 'Rail Brackets & Fishplates', 'كوابيل وسبورتينات الدلائل', 2
    UNION ALL SELECT 'guide-shoes-and-liners', 'Guide Shoes & Liners', 'كراسي الحركة وحشواتها', 3
    UNION ALL SELECT 'counterweight-parts', 'Counterweight Parts', 'أثقال الموازنة', 4
    UNION ALL SELECT 'limit-switches', 'Limit Switches', 'نهايات المشوار', 5
    UNION ALL SELECT 'magnetic-switches', 'Magnetic Switches', 'مفاتيح مغناطيسية', 6
    UNION ALL SELECT 'buffers-and-pit', 'Buffers & Pit', 'صدادات الحفرة', 7) `n` ON `n`.`slug` COLLATE utf8mb4_unicode_ci = `c`.`slug` COLLATE utf8mb4_unicode_ci
JOIN `categories` `p` ON `p`.`slug` = 'rails-and-frame'
JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction'
SET `c`.`parentId` = `p`.`id`, `c`.`name` = `n`.`name`, `c`.`nameAr` = `n`.`nameAr`, `c`.`order` = `n`.`place`,
    `c`.`image` = CONCAT('https://montralift.com/images/categories/', `c`.`slug`, '.webp?v=1'), `c`.`updatedAt` = CURRENT_TIMESTAMP(3);
UPDATE `categories` `c`
JOIN (SELECT 'travelling-cables' AS `slug`, 'Travelling Cables' AS `name`, 'كابلات مرنة' AS `nameAr`, 1 AS `place`
    UNION ALL SELECT 'wires-and-rolls', 'Wires & Rolls', 'أسلاك ولفات', 2
    UNION ALL SELECT 'terminals-and-trunking', 'Terminals & Trunking', 'روزتات وترنكات', 3
    UNION ALL SELECT 'bolts-beams-and-fixings', 'Bolts, Beams & Fixings', 'مسامير وكمرات', 4) `n` ON `n`.`slug` COLLATE utf8mb4_unicode_ci = `c`.`slug` COLLATE utf8mb4_unicode_ci
JOIN `categories` `p` ON `p`.`slug` = 'cables-and-wiring'
JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction'
SET `c`.`parentId` = `p`.`id`, `c`.`name` = `n`.`name`, `c`.`nameAr` = `n`.`nameAr`, `c`.`order` = `n`.`place`,
    `c`.`image` = CONCAT('https://montralift.com/images/categories/', `c`.`slug`, '.webp?v=1'), `c`.`updatedAt` = CURRENT_TIMESTAMP(3);
UPDATE `categories` `c`
JOIN (SELECT 'home-lifts' AS `slug`, 'Home Lifts' AS `name`, 'مصاعد منزلية' AS `nameAr`, 1 AS `place`
    UNION ALL SELECT 'hydraulic-units', 'Hydraulic Lifts', 'المصعد الهيدروليك', 2) `n` ON `n`.`slug` COLLATE utf8mb4_unicode_ci = `c`.`slug` COLLATE utf8mb4_unicode_ci
JOIN `categories` `p` ON `p`.`slug` = 'complete-lifts'
JOIN `categories` `g` ON `g`.`slug` = 'machines-and-traction'
SET `c`.`parentId` = `p`.`id`, `c`.`name` = `n`.`name`, `c`.`nameAr` = `n`.`nameAr`, `c`.`order` = `n`.`place`,
    `c`.`image` = CONCAT('https://montralift.com/images/categories/', `c`.`slug`, '.webp?v=1'), `c`.`updatedAt` = CURRENT_TIMESTAMP(3);

-- 5. Loaded again by an old workbook: what is still filed under a retired address joins the shelf that took its place
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'door-locks-and-cams'
JOIN `categories` `t` ON `t`.`slug` = 'door-locks';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'door-locks-and-cams'
JOIN `categories` `t` ON `t`.`slug` = 'door-locks'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3);
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'batteries'
JOIN `categories` `t` ON `t`.`slug` = 'batteries-and-chargers';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'batteries'
JOIN `categories` `t` ON `t`.`slug` = 'batteries-and-chargers'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3);
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'transformers-and-chargers'
JOIN `categories` `t` ON `t`.`slug` = 'transformers-and-bridges';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'transformers-and-chargers'
JOIN `categories` `t` ON `t`.`slug` = 'transformers-and-bridges'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3);
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'call-stations-and-cops'
JOIN `categories` `t` ON `t`.`slug` = 'car-operating-panels';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'call-stations-and-cops'
JOIN `categories` `t` ON `t`.`slug` = 'car-operating-panels'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3);

-- 6. Products that sat on a mixed shelf, by what their name says they are
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-panels'
JOIN `categories` `t` ON `t`.`slug` = 'access-control'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'أكسس';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-panels'
JOIN `categories` `t` ON `t`.`slug` = 'access-control'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'أكسس';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-panels'
JOIN `categories` `t` ON `t`.`slug` = 'car-operating-panels'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^علبة صيانة';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-panels'
JOIN `categories` `t` ON `t`.`slug` = 'car-operating-panels'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^علبة صيانة';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-panels'
JOIN `categories` `t` ON `t`.`slug` = 'buffers-and-pit'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^لوحة صيانة بئر';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-panels'
JOIN `categories` `t` ON `t`.`slug` = 'buffers-and-pit'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^لوحة صيانة بئر';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-cards'
JOIN `categories` `t` ON `t`.`slug` = 'phase-protection'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'سقوط فاز';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-cards'
JOIN `categories` `t` ON `t`.`slug` = 'phase-protection'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'سقوط فاز';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-cards'
JOIN `categories` `t` ON `t`.`slug` = 'transformers-and-bridges'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'بريدج';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'control-cards'
JOIN `categories` `t` ON `t`.`slug` = 'transformers-and-bridges'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'بريدج';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'relays'
JOIN `categories` `t` ON `t`.`slug` = 'phase-protection'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'سقوط';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'relays'
JOIN `categories` `t` ON `t`.`slug` = 'phase-protection'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'سقوط';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'transformers-and-bridges'
JOIN `categories` `t` ON `t`.`slug` = 'phase-protection'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'مصحح فازات|تصحيح أوجه';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'transformers-and-bridges'
JOIN `categories` `t` ON `t`.`slug` = 'phase-protection'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'مصحح فازات|تصحيح أوجه';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'transformers-and-bridges'
JOIN `categories` `t` ON `t`.`slug` = 'batteries-and-chargers'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^شاحن|^أدابتور|UPS';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'transformers-and-bridges'
JOIN `categories` `t` ON `t`.`slug` = 'batteries-and-chargers'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^شاحن|^أدابتور|UPS';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'emergency-rescue-devices'
JOIN `categories` `t` ON `t`.`slug` = 'batteries-and-chargers'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^بطارية';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'emergency-rescue-devices'
JOIN `categories` `t` ON `t`.`slug` = 'batteries-and-chargers'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^بطارية';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'door-locks'
JOIN `categories` `t` ON `t`.`slug` = 'door-cams'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^كامة|بريدج كامة';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'door-locks'
JOIN `categories` `t` ON `t`.`slug` = 'door-cams'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^كامة|بريدج كامة';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'door-parts'
JOIN `categories` `t` ON `t`.`slug` = 'door-cams'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^كامة';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'door-parts'
JOIN `categories` `t` ON `t`.`slug` = 'door-cams'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^كامة';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'door-parts'
JOIN `categories` `t` ON `t`.`slug` = 'door-closers'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^طلمبة';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'door-parts'
JOIN `categories` `t` ON `t`.`slug` = 'door-closers'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^طلمبة';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'car-operating-panels'
JOIN `categories` `t` ON `t`.`slug` = 'hall-call-stations'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^طلب|^علبة طلبات';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'car-operating-panels'
JOIN `categories` `t` ON `t`.`slug` = 'hall-call-stations'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^طلب|^علبة طلبات';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'governors-and-safety-gear'
JOIN `categories` `t` ON `t`.`slug` = 'buffers-and-pit'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^سوستة بئر';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'governors-and-safety-gear'
JOIN `categories` `t` ON `t`.`slug` = 'buffers-and-pit'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^سوستة بئر';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'hydraulic-units'
JOIN `categories` `t` ON `t`.`slug` = 'buffers-and-pit'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^بفر';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'hydraulic-units'
JOIN `categories` `t` ON `t`.`slug` = 'buffers-and-pit'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^بفر';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'push-buttons-and-indicators'
JOIN `categories` `t` ON `t`.`slug` = 'buffers-and-pit'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'ستوب بير|توقف طوارئ للبئر';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'push-buttons-and-indicators'
JOIN `categories` `t` ON `t`.`slug` = 'buffers-and-pit'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'ستوب بير|توقف طوارئ للبئر';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'sheaves-and-pulleys'
JOIN `categories` `t` ON `t`.`slug` = 'oils-and-lubricants'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^كاوتش ماكينة';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'sheaves-and-pulleys'
JOIN `categories` `t` ON `t`.`slug` = 'oils-and-lubricants'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP '^كاوتش ماكينة';
INSERT INTO `activity_logs` (`id`, `type`, `entityType`, `entityId`, `action`, `description`, `metadata`, `createdAt`)
SELECT UUID(), 'ITEM_UPDATED', 'item', `i`.`id`, 'category_changed', CONCAT('Catalogue by part: ', `f`.`name`, ' -> ', `t`.`name`),
    JSON_OBJECT('from', `f`.`id`, 'to', `t`.`id`, 'by', 'catalogue_by_part'), CURRENT_TIMESTAMP(3)
FROM `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'travelling-cables'
JOIN `categories` `t` ON `t`.`slug` = 'wires-and-rolls'
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'أحزمة ربط';
UPDATE `items` `i`
JOIN `categories` `f` ON `f`.`id` = `i`.`categoryId` AND `f`.`slug` = 'travelling-cables'
JOIN `categories` `t` ON `t`.`slug` = 'wires-and-rolls'
SET `i`.`categoryId` = `t`.`id`, `i`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE COALESCE(`i`.`nameAr`, `i`.`name`) REGEXP 'أحزمة ربط';

-- 7. Nothing is left in these: switched off, not deleted
UPDATE `categories` `c`
LEFT JOIN `items` `i` ON `i`.`categoryId` = `c`.`id`
LEFT JOIN `categories` `k` ON `k`.`parentId` = `c`.`id` AND `k`.`isActive` = true
SET `c`.`isActive` = false, `c`.`image` = NULL, `c`.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `c`.`slug` IN ('door-locks-and-cams', 'batteries', 'transformers-and-chargers', 'call-stations-and-cops', 'electrical-components', 'safety-components') AND `i`.`id` IS NULL AND `k`.`id` IS NULL;

-- 8. A trader goes on hearing of what he sells: his interest in a shelf follows its goods. No request is sent for it.
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'electrical-components') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('contactors', 'circuit-breakers', 'relays', 'overload-relays', 'phase-protection', 'transformers-and-bridges', 'batteries-and-chargers');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'safety-components') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('governors-and-safety-gear', 'photocells-and-light-curtains', 'limit-switches', 'magnetic-switches', 'buffers-and-pit');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'machines-and-traction') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('hydraulic-units');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'rails-and-frame') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('bolts-beams-and-fixings');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'door-locks') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('door-cams');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'door-parts') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('door-cams', 'door-closers');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'car-operating-panels') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('hall-call-stations');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'transformers-and-bridges') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('batteries-and-chargers', 'phase-protection');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'control-cards') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('transformers-and-bridges', 'phase-protection');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'relays') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('phase-protection');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'emergency-rescue-devices') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('batteries-and-chargers');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'governors-and-safety-gear') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('buffers-and-pit');
INSERT IGNORE INTO `trader_categories` (`id`, `traderId`, `categoryId`, `createdAt`)
SELECT UUID(), `s`.`traderId`, `n`.`id`, CURRENT_TIMESTAMP(3)
FROM (SELECT `tc`.`traderId` FROM `trader_categories` `tc` JOIN `categories` `o` ON `o`.`id` = `tc`.`categoryId` WHERE `o`.`slug` = 'hydraulic-units') `s`
JOIN `categories` `n` ON `n`.`slug` IN ('buffers-and-pit');

-- 9. Applications still to be decided name a shelf that is open
UPDATE `partner_applications` `a` JOIN `categories` `o` ON `o`.`slug` = 'electrical-components' JOIN `categories` `n` ON `n`.`slug` = 'control-systems'
SET `a`.`categoryIds` = CAST(REPLACE(CAST(`a`.`categoryIds` AS CHAR), `o`.`id`, `n`.`id`) AS JSON)
WHERE JSON_CONTAINS(`a`.`categoryIds`, JSON_QUOTE(`o`.`id`));
UPDATE `partner_applications` `a` JOIN `categories` `o` ON `o`.`slug` = 'safety-components' JOIN `categories` `n` ON `n`.`slug` = 'governors-and-safety-gear'
SET `a`.`categoryIds` = CAST(REPLACE(CAST(`a`.`categoryIds` AS CHAR), `o`.`id`, `n`.`id`) AS JSON)
WHERE JSON_CONTAINS(`a`.`categoryIds`, JSON_QUOTE(`o`.`id`));

-- 10. Materials pattern: the calls on the floors have their own shelf now, and the coverage report leaves out the new small ones
UPDATE `bom_pattern_items` `b` JOIN `categories` `o` ON `o`.`slug` = 'car-operating-panels' JOIN `categories` `n` ON `n`.`slug` = 'hall-call-stations'
SET `b`.`categoryId` = IF(`b`.`categoryId` = `o`.`id`, `n`.`id`, `b`.`categoryId`),
    `b`.`alternatives` = CAST(REPLACE(CAST(`b`.`alternatives` AS CHAR), `o`.`id`, `n`.`id`) AS JSON)
WHERE `b`.`productRole` = 'landing_call_station';
UPDATE `bom_patterns` `p` JOIN `categories` `n` ON `n`.`slug` = 'door-cams'
SET `p`.`coverageExclusions` = JSON_ARRAY_APPEND(`p`.`coverageExclusions`, '$.categoryIds', `n`.`id`)
WHERE JSON_TYPE(JSON_EXTRACT(`p`.`coverageExclusions`, '$.categoryIds')) = 'ARRAY'
  AND NOT JSON_CONTAINS(JSON_EXTRACT(`p`.`coverageExclusions`, '$.categoryIds'), JSON_QUOTE(`n`.`id`));
UPDATE `bom_patterns` `p` JOIN `categories` `n` ON `n`.`slug` = 'door-closers'
SET `p`.`coverageExclusions` = JSON_ARRAY_APPEND(`p`.`coverageExclusions`, '$.categoryIds', `n`.`id`)
WHERE JSON_TYPE(JSON_EXTRACT(`p`.`coverageExclusions`, '$.categoryIds')) = 'ARRAY'
  AND NOT JSON_CONTAINS(JSON_EXTRACT(`p`.`coverageExclusions`, '$.categoryIds'), JSON_QUOTE(`n`.`id`));
UPDATE `bom_patterns` `p` JOIN `categories` `n` ON `n`.`slug` = 'phase-protection'
SET `p`.`coverageExclusions` = JSON_ARRAY_APPEND(`p`.`coverageExclusions`, '$.categoryIds', `n`.`id`)
WHERE JSON_TYPE(JSON_EXTRACT(`p`.`coverageExclusions`, '$.categoryIds')) = 'ARRAY'
  AND NOT JSON_CONTAINS(JSON_EXTRACT(`p`.`coverageExclusions`, '$.categoryIds'), JSON_QUOTE(`n`.`id`));
UPDATE `bom_patterns` `p` JOIN `categories` `n` ON `n`.`slug` = 'buffers-and-pit'
SET `p`.`coverageExclusions` = JSON_ARRAY_APPEND(`p`.`coverageExclusions`, '$.categoryIds', `n`.`id`)
WHERE JSON_TYPE(JSON_EXTRACT(`p`.`coverageExclusions`, '$.categoryIds')) = 'ARRAY'
  AND NOT JSON_CONTAINS(JSON_EXTRACT(`p`.`coverageExclusions`, '$.categoryIds'), JSON_QUOTE(`n`.`id`));

-- 11. Fault codes that pointed at the closed «safety components» shelf: a code about the brake at the contactors that feed
-- it, the others at the limit switches of the safety chain. Never a code's meaning, causes or steps.
UPDATE `fault_codes` `f` JOIN `categories` `o` ON `o`.`slug` = 'safety-components' JOIN `categories` `n` ON `n`.`slug` = 'contactors'
SET `f`.`relatedCategoryIds` = CAST(REPLACE(CAST(`f`.`relatedCategoryIds` AS CHAR), `o`.`id`, `n`.`id`) AS JSON)
WHERE JSON_CONTAINS(`f`.`relatedCategoryIds`, JSON_QUOTE(`o`.`id`)) AND JSON_CONTAINS(`f`.`guideSlugs`, JSON_QUOTE('فرامل-المصعد'));
UPDATE `fault_codes` `f` JOIN `categories` `o` ON `o`.`slug` = 'safety-components' JOIN `categories` `n` ON `n`.`slug` = 'limit-switches'
SET `f`.`relatedCategoryIds` = CAST(REPLACE(CAST(`f`.`relatedCategoryIds` AS CHAR), `o`.`id`, `n`.`id`) AS JSON)
WHERE JSON_CONTAINS(`f`.`relatedCategoryIds`, JSON_QUOTE(`o`.`id`)) AND true;
