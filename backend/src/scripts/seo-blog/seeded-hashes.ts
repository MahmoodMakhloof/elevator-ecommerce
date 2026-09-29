/**
 * sha256 of every `contentAr` this seeder has ever written. The seeder only
 * replaces a post whose current body is one of these — i.e. nobody has edited
 * it in the admin since it was seeded. Anything else is an admin edit and is
 * left alone.
 *
 * When you change an article's content, add its new hash (the spec prints it)
 * and keep the old ones — the old ones are what lets prod be upgraded.
 */
export const SEEDED_CONTENT_HASHES = new Set<string>([
  // 2026-07-25 originals, hashed from production.
  '41138133f55b24062d4b6d54319683d47248c780b4cb8a11aba49727f583eef2',
  'e0d8eec56ac648fde3d09501c476c495452cd94560db243c3b84492e15734ddf',
  'ac5b69259fc51df5c898dc9a7bb8d4c035a01fb71d7e7bf16472d908601caf82',
  '815fd50705bcd5ddb33c1fb57be317ae68a4fe174f8f4dc0da3e0aa79167fab9',
  '3550d9c5be6100fb7842ca80c84e051bd0397b76518a981408af7a27e70c5b38',
  // 2026-09-26 wave.
  '008bfcdf125dfc4e95bb3d97ce7ba685bb663fe476f9892205c906756b81c73e', // اسعار-قطع-غيار-المصاعد-في-مصر-2026
  '38cd6cc5557fc4b91f8611b8e6330ccff57db56a04d4274b2bdbbe39f99340b8', // انواع-المصاعد
  '56ce2c940d20d6122853df37a87e5060b3a8a7e1cb4b6585f9aee66f65f6f619', // انواع-قطع-غيار-المصاعد-ووظيفتها
  '5f5d3b058a8410683d5297266efbf2c16a09498690a80aa0c18885765a403670', // اسعار-الاسانسيرات-في-مصر
  '63a715b5e4f300d5d6fcca97a8c10326bdb8de0c3d309fe81bd478936b51ba89', // كيف-تختار-قطع-غيار-مصعد-اصلية
  '6d54e651fc53ebf3b0ef95a937309253d04b2b543caf93c6c60ee7168b7f59c2', // ماكينة-الاسانسير
  '73081ac9f196bc9f096094408e4b2280df74090bee1ac8a70f455a891f8a7541', // رخصة-الاسانسير
  '8156c4dde2300472450a96052094a94bb41d9882e355327cf0785b67fbb48a0f', // متى-يجب-تغيير-قطع-غيار-المصعد
  '8256d9b088c08c67b94d71ef697ab602dacff38896890b9cdec0e7a13edb5e92', // تكلفة-تركيب-الاسانسير
  '90ed259589e6ca60f7884c080a78f7fdeb0a3aa08e41b7300c78579ac8d9aa65', // مقاسات-بئر-المصعد
  'a7c4345d37e17fd86d2fb3978071551ba74d29f7b070eb3e80b47c3e262564f5', // اعطال-الاسانسير
  'b0a867ce5ec4a6c61c7b665a6d824687f63175642d605258bf58e6549788112b', // افضل-ماركات-قطع-غيار-المصاعد-في-مصر
  'bcae78bbe0854fc668c03d4d8c67beea7134312a452f33db46f181ac907e7c5a', // صيانة-الاسانسير
  'e08bc385d90d757cd1d7c896f952ce82db877c8568bd8993db0fca04c0bd2527', // ابواب-الاسانسير
  'f3296f126ccb2c378c6252895cce37a43c7c2ce04741a411e3b06a5c562a83ad', // الاسانسير-المنزلي
  // 2026-09-29 wave 3 + /design-cabin → /studio link update.
  '07930435c35fc46c87aa341ce42fbbd27ac118c9b0143522c7dbd006fabb8a01', // انواع-المصاعد
  '1954d57d13c339435c32175180cca4a4a984e5392e7830cf3319beb6a5d957bd', // ديكور-كابينة-الاسانسير
  '27d1bd6ce7212ffe095e32d7cad3c17167764e326a47037a44936598eaf6090f', // الاسانسير-المنزلي
  '2c825eb3b5828b6002d3471e3352194e53f8d6eadb1ba61a5ec1544c5f12b527', // كيف-تختار-شركة-مصاعد
  '2d6b0553f274b175326105f5fc685d4e0c05eefda8d2f6a58248b2c9d59c60ac', // مصاعد-البضائع-والسيارات
  '313bbac91f758c2b9e0bd5860784f9de20e473c71606cc3a4fdea495212820a9', // الاسانسير-المستعمل
  '35d1af763871c1634f0df0427977ae179cbcfb4b13f88dceec59b4d66fd1d847', // كنترول-الاسانسير-والكارت
  '41a9e410ebb414be10be7eb92e626908a6f3eade82bcc180265a34c1de10f654', // ابواب-الاسانسير
  '42ef10ba00a8008170829b1b14cdad71594d3a2a5afd684aa73fde4f872f4a32', // مقاسات-بئر-المصعد
  '5577063471e57d6bdd0eddb277c531cdc21e2347648e1c276add1d677107fafe', // تكلفة-تركيب-الاسانسير
  '753ff3e247fe8d395e21f60f91b6b899548f57b696d7ea1eb91ef74546f0820b', // اسعار-الاسانسيرات-في-مصر
  '9887a27dce61ad5687ac2da65fb78f59bcdc33758fb002e92d18de97d41f1971', // الاسانسير-الهيدروليك
  'a5ae575205026e4133f18471094697d800563014aeeb47c4d91a2a72557d11d6', // الاسانسير-الخارجي-والبانوراما
  'b96835c2b32b2f36b14a357fa2665e69a697a262a0f7fb6143edc8fd1b464e42', // شفرة-وريموت-الاسانسير
  'e7a084d20c35316a4ecd2eb6b1f46930da8de126b297d3d2a2c43d4cb1b9b6b2', // زيت-ماكينة-الاسانسير
  'ea676fb7bc4adc5b89ab251304ac617d2ab858eee054266f004e5ffc509706c1', // طوارئ-الاسانسير
  // 2026-09-29 wave 3, articles 26–30.
  '2053ab6c6732d214c013062757cf373ac395cbc355288cfc3271a68afcc5293c', // تجديد-الاسانسير-القديم
  '51a0d4a8da5193e497a929a0b7466c08f8e2979d67fba3b088327553af573a12', // مصعد-الطعام
  '753a97caf8b4d96876db6faf675a675b1866f56990b4641a137fd3f8cc439c3c', // استهلاك-الاسانسير-للكهرباء
  '912a3772735069a7261714efa4e79c5f685c1bfc49f8b284debef13d69cedd4f', // اسانسير-كبار-السن
  '9f27c330ce89b02057e1041038261e938da80bf7d42bc2af72f70679546f180f', // تركيب-اسانسير-في-عمارة-قديمة
]);
