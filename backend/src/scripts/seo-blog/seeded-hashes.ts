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
  // 2026-12-25: new 3D pictures with numbered legends, open-market wording.
  '1ddee061e0094b2f8a64a4d67a4843dd321e8cc31a1781c5e584619ba694aad4', // ابواب-الاسانسير
  '9cb21a8e04e208fd1c2f7ba3c5097a5cfc2766021eae67fe9055107f66a09048', // اسانسير-كبار-السن
  '3a0b14503ddf9a8a48edabe64515ecd72ad55f0d3bd7591d33f166e49b19e380', // استهلاك-الاسانسير-للكهرباء
  'd40d1dbe7baf4bc8af424591cadcd76cc6171b3db3bba1804ffd4b02aade1182', // اسعار-الاسانسيرات-في-مصر
  'bbf39b665bd5ad6d6ea8f18c32e648948103b244eff6e2d8a7427289cbe75498', // اسعار-قطع-غيار-المصاعد-في-مصر-2026
  '1e46f9fb07b5ec47c7d9f5840c6f43696f3e7629fcdd60e5a805f44f522acd32', // اعطال-الاسانسير
  '2737e97cfa734f7da5783bbd033431498ecade6acb25434af6185c35b9be2c88', // افضل-ماركات-قطع-غيار-المصاعد-في-مصر
  'f515d29395aae010073177526561036fbb2e2f9d24563dc05cc75d5026398202', // الاسانسير-الخارجي-والبانوراما
  'b2757b29978df8a57c875786d049aef51b1f8adee0ccb8dee3687e56aadb02d7', // الاسانسير-المستعمل
  '595d4167df5a6f510c105b89b50a41de48593266b1d59336389aaf5e02280b18', // الاسانسير-المنزلي
  '85c991aafc1887a8378ddfc1cfc84dc79634a334eafdf1453346d3402f0d74ed', // الاسانسير-الهيدروليك
  'baf849421d4674dd4705618e616d5aadd16e29dfa9a9bc03446c8a7e505b68c0', // انواع-المصاعد
  '167e97fd949bc37af19291e2aabe4c68b5222b1a9f39a2a8630b2eb17a43e82e', // انواع-قطع-غيار-المصاعد-ووظيفتها
  '72b6c4ce377339d7ce99c4f79277e68c64b1c4e07e7328272f3d1999578b73db', // تجديد-الاسانسير-القديم
  '38f22c8ffe46eecf78c15ed83ed093b32f2a47a11a4784be0884b71136c373c6', // تركيب-اسانسير-في-عمارة-قديمة
  'fd6799e6f726803993520953f33253079039cf142f9969e403665cc8a79756aa', // تكلفة-تركيب-الاسانسير
  '9938a525a2892ca093f027068c28f596f599184979c74950587b3291b8564bc5', // ديكور-كابينة-الاسانسير
  'b94fabb69246c73883f43fe24208b0637befc564aae2d72896dfdd441a70059a', // رخصة-الاسانسير
  '8b85cb0712594a61213b79a4eace928d3d7196a24929a8d7e5d5efaf8400bd86', // زيت-ماكينة-الاسانسير
  '68d56f79e2bd3d4a8a81127bb15afc8d997f954480ef51a40b86604344a3407c', // شفرة-وريموت-الاسانسير
  '80a204cca6410b19c576078eb7fe793252a0ff6dbeeeffe3cba828575f09c868', // صيانة-الاسانسير
  'b9bc93dee20b2e93b0ac5709e69212987218fe3b06c1f88a394f55fbd013397e', // طوارئ-الاسانسير
  '7d6d2a4940936c75e7980ef1c1fd1630e739fbd003e140837adceec3a07f43de', // كنترول-الاسانسير-والكارت
  '9e43efd9832b37e9ccb3a9109a042433d94ec84b387ab3e58b81fd96a323201a', // كيف-تختار-شركة-مصاعد
  '3eb064fd68e78c2acd1c3901090807ea0d217e8acba2b1dc3218062949a60d2f', // كيف-تختار-قطع-غيار-مصعد-اصلية
  '4f94b0fc7cbb59f811163c6f4d7e59457f6a65ed8ae3b6cf5956ba31c40931c1', // ماكينة-الاسانسير
  'f699da343caeb81f58a0643708727120f06132653ffcc6db1f2cabfc16d42a6a', // متى-يجب-تغيير-قطع-غيار-المصعد
  '663d228e6a15040a65ee3d58ac14fe887fe2fcdd0b46c03c131007e564bb8faa', // مصاعد-البضائع-والسيارات
  '8b91cac386daf005dc662023f5914df1afcc2668670d55b76c472606173107bd', // مصعد-الطعام
  '1110ed57d5e554264867eb9dcde4721ee726801d2e504931fe1f2606f9606226', // مقاسات-بئر-المصعد
  // 2026-12-26: links follow the catalogue by part.
  '1af7660ce4fb25adba3def5123ed00cd883032c07538909aa5e9b7030de2148b', // الاسانسير-المستعمل
  '2e72b87b3a953e5f54c0944bbe27f44a48865e6a8ea6ff6153f790428f88bbaf', // كنترول-الاسانسير-والكارت
  'd0df8a239a8114ead14b60bbf83efaea6a22d612d9da57715b907ef5f5332c9b', // انواع-قطع-غيار-المصاعد-ووظيفتها
  '38122d9b0d1ee703191dc435dfaff23a06567ba52ca92f5d1db4dfa461e08ad5', // كيف-تختار-قطع-غيار-مصعد-اصلية
  '5eebbc9f3f49e58d30c1c6e15f4c42146593c9a4514e4df2a83c0b12744571c8', // ديكور-كابينة-الاسانسير
  '66f9610a5abde7c852f14938d1f4eeeff2ead5a3c9bf617a8567ab100106dab1', // ابواب-الاسانسير
  '6b0f829fa0f9961d355b2e9c72e2cf4458a42054b4d4cef1e69878f8bd0187a1', // تجديد-الاسانسير-القديم
  '6b4ee95394f6ce73de71e147a5c717b56350a3edcb0af78c8d6354b20953df7a', // رخصة-الاسانسير
  '771aaf737853e0d912fdc74014d3be6a746087d5730815d5517d3c148db22402', // اسانسير-كبار-السن
  '7ba46a464e9d4a51c22b318951fb1c0e25c1bbf1c497f819f79241d4cbe5d539', // الاسانسير-المنزلي
  '7cda3ecf0068419a4c224b0e6b28bc50ec2194b24f4ae2b293c21d9079e4ad98', // اسعار-قطع-غيار-المصاعد-في-مصر-2026
  'a71b790c3b8be7dbb2d4fec2254edd261bfe2baea6f6f00cddd3a0bbb9dd032a', // اعطال-الاسانسير
  'b644273253e3ea3fda9000edee6289bb9bc0ef934fd6ec4265b7480d6f85b822', // استهلاك-الاسانسير-للكهرباء
  'cd549892f003e6024ef3436f5058e4c1744b7a3f848fa0b724ac4dd1f45d0033', // افضل-ماركات-قطع-غيار-المصاعد-في-مصر
  'da4204f5312f4148a1def704de94af5a88cb8da58226453e5e30b6943a84e6c2', // طوارئ-الاسانسير
  'f8d3610a24d39f006dc8bbaa84287c502955677510cac7c96a277a2079a577a8', // متى-يجب-تغيير-قطع-غيار-المصعد
  // 2026-12-26: a lift in the light well, and an entry fob's code.
  'a5ad8eaba2bb540db32c987c0741cab6cc04d96992e63e4ae8ad5abc9b99f760', // تركيب-اسانسير-في-عمارة-قديمة
  'b024c98d886110bb4003756c15804b95a431e3286160a1ddfc6b65fe006fe70d', // شفرة-وريموت-الاسانسير
]);
