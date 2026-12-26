-- Codes that point at better guides, now that the maintenance guide has six new parts (hydraulic, pit, ropes, rails,
-- counterweight, safety gear) and the safety chain has its own lesson and drill. Only the general guide links change,
-- never a code's meaning, causes or steps, and only where they are still as they were shipped: an admin's own choice stays.

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["أبواب-المصعد-لا-تغلق","أبواب-المصعد"]' AS JSON)
WHERE `c`.`code` = '67' AND `c`.`guideSlugs` = CAST('["أبواب-المصعد-لا-تغلق"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["المصعد-الهيدروليك"]' AS JSON)
WHERE `c`.`code` = '70' AND `c`.`guideSlugs` = CAST('["محرك-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["حساسات-المصعد","دائرة-الأمان","فرامل-المصعد"]' AS JSON)
WHERE `c`.`code` = '81' AND `c`.`guideSlugs` = CAST('["دائرة-الأمان","حساسات-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["حساسات-المصعد","المصعد-الهيدروليك"]' AS JSON)
WHERE `c`.`code` = '82' AND `c`.`guideSlugs` = CAST('["حساسات-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["فرامل-المصعد","المصعد-الهيدروليك"]' AS JSON)
WHERE `c`.`code` = '85' AND `c`.`guideSlugs` = CAST('["فرامل-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["فرامل-المصعد","المصعد-الهيدروليك"]' AS JSON)
WHERE `c`.`code` = '86' AND `c`.`guideSlugs` = CAST('["فرامل-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["فرامل-المصعد","المصعد-الهيدروليك"]' AS JSON)
WHERE `c`.`code` = '87' AND `c`.`guideSlugs` = CAST('["فرامل-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["حفرة-المصعد","فحوص-زيارة-الصيانة"]' AS JSON)
WHERE `c`.`code` = '88' AND `c`.`guideSlugs` = CAST('["فحوص-زيارة-الصيانة"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'veg2000'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'vega'
SET `c`.`guideSlugs` = CAST('["فرامل-المصعد","المصعد-الهيدروليك"]' AS JSON)
WHERE `c`.`code` = '89' AND `c`.`guideSlugs` = CAST('["فرامل-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = '2020'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["فرامل-المصعد","البريدج"]' AS JSON)
WHERE `c`.`code` = '13' AND `c`.`guideSlugs` = CAST('["فرامل-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = '2020'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["كارتة-التشغيل","دوائر-الجهد"]' AS JSON)
WHERE `c`.`code` = '15' AND `c`.`guideSlugs` = CAST('["كارتة-التشغيل"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["دائرة-الأمان","المصعد-لا-يتحرك"]' AS JSON)
WHERE `c`.`code` = '01' AND `c`.`guideSlugs` = CAST('["المصعد-لا-يتحرك","دوائر-الجهد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["أبواب-المصعد-لا-تغلق","دائرة-الأمان"]' AS JSON)
WHERE `c`.`code` = '02' AND `c`.`guideSlugs` = CAST('["أبواب-المصعد-لا-تغلق","أبواب-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["أقفال-الأبواب","دائرة-الأمان"]' AS JSON)
WHERE `c`.`code` = '03' AND `c`.`guideSlugs` = CAST('["أقفال-الأبواب","أبواب-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["دائرة-الأمان","لوحة-الطلبات"]' AS JSON)
WHERE `c`.`code` = '11' AND `c`.`guideSlugs` = CAST('["المصعد-لا-يتحرك","لوحة-الطلبات"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["حساسات-المصعد","دائرة-الأمان"]' AS JSON)
WHERE `c`.`code` = '14' AND `c`.`guideSlugs` = CAST('["حساسات-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["أقفال-الأبواب","دائرة-الأمان"]' AS JSON)
WHERE `c`.`code` = '16' AND `c`.`guideSlugs` = CAST('["أقفال-الأبواب"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["أبواب-المصعد","دائرة-الأمان"]' AS JSON)
WHERE `c`.`code` = '17' AND `c`.`guideSlugs` = CAST('["أقفال-الأبواب","أبواب-المصعد"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["فحوص-زيارة-الصيانة","كارتة-التشغيل"]' AS JSON)
WHERE `c`.`code` = '22' AND `c`.`guideSlugs` = CAST('["كارتة-التشغيل"]' AS JSON);

UPDATE `fault_codes` `c`
JOIN `fault_code_models` `m` ON `m`.`id` = `c`.`modelId` AND `m`.`slug` = 'control-card'
JOIN `fault_code_brands` `b` ON `b`.`id` = `m`.`brandId` AND `b`.`slug` = 'kas'
SET `c`.`guideSlugs` = CAST('["دائرة-الأمان","كارتة-التشغيل"]' AS JSON)
WHERE `c`.`code` = '24' AND `c`.`guideSlugs` = CAST('["كارتة-التشغيل","دوائر-الجهد"]' AS JSON);
