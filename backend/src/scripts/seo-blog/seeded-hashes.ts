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
]);
