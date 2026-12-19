// Runs INSIDE elevator-test-backend. Creates tester accounts + minimal fixtures. Idempotent.
const { PrismaClient } = require('@prisma/client'); const bcrypt = require('bcrypt');
if (!/test-api/.test(process.env.BACKEND_URL || '')) { console.error('not staging'); process.exit(2); }
const p = new PrismaClient(); const PW = process.env.STAGING_PW;
(async () => {
  const hash = await bcrypt.hash(PW, 12); const D = 'staging.montralift.test';
  const u = (k, role, name, extra = {}) => p.user.upsert({ where: { email: `${k}@${D}` }, update: { password: hash, isActive: true, role, ...extra }, create: { email: `${k}@${D}`, password: hash, name, role, isActive: true, createdAt: new Date(Date.now() - 30 * 864e5), ...extra } });
  const out = {};
  out.admin = (await u('admin', 'ADMIN', 'أدمن التجربة', { isSuperAdmin: true })).id;
  out.finance = (await u('finance', 'FINANCE', 'مالية التجربة')).id;
  out.customer = (await u('customer', 'CUSTOMER', 'عميل التجربة')).id;
  out.stranger = (await u('stranger', 'CUSTOMER', 'عميل تاني')).id;
  let cat = await p.category.findFirst({ where: { slug: 'staging-machines' } }) || await p.category.create({ data: { name: 'Staging machines', nameAr: 'ماكينات (تجربة)', slug: 'staging-machines' } });
  out.categoryId = cat.id;
  for (const [k, phone, name] of [['trader', '01012345678', 'شركة النور التجريبية'], ['trader2', '01099887766', 'شركة الأمل التجريبية']]) {
    const t = await u(k, 'TRADER', name); const data = { companyName: name, isVerified: true, isActive: true, phone, whatsappPhone: phone };
    const pr = await p.traderProfile.upsert({ where: { userId: t.id }, update: data, create: { userId: t.id, companySlug: `staging-${k}`, ...data } });
    out[k] = t.id; out[k + 'Profile'] = pr.id;
  }
  { // Cabin factory: CABIN_MANUFACTURER + TraderProfile flagged isCabinManufacturer (not a parts supplier).
    const f = await u('factory', 'CABIN_MANUFACTURER', 'مصنع كبائن التجربة'); const phone = '01155443322';
    const data = { companyName: 'مصنع كبائن التجربة', isVerified: true, isActive: true, phone, whatsappPhone: phone, isCabinManufacturer: true, isSupplier: false };
    const pr = await p.traderProfile.upsert({ where: { userId: f.id }, update: data, create: { userId: f.id, companySlug: 'staging-factory', ...data } });
    out.factory = f.id; out.factoryProfile = pr.id;
  }
  const sc = await p.serviceCategory.upsert({ where: { slug: 'repair' }, update: {}, create: { slug: 'repair', nameAr: 'إصلاح أعطال', nameEn: 'Repairs' } }); out.serviceCategoryId = sc.id;
  const reg = await p.region.findFirst({ where: { countryCode: 'EG' } }) || await p.region.create({ data: { countryCode: 'EG', nameAr: 'القاهرة', nameEn: 'Cairo', latitude: 30, longitude: 31 } }); out.regionId = reg.id;
  for (let i = 1; i <= 3; i++) {
    const t = await u(`tech${i}`, 'CUSTOMER', `فني تجربة ${i}`, { proType: 'TECHNICIAN', proVerifiedAt: new Date() });
    let prof = await p.serviceProviderProfile.findFirst({ where: { userId: t.id } });
    if (!prof) prof = await p.serviceProviderProfile.create({ data: { userId: t.id, kind: 'TECHNICIAN', displayName: `فني تجربة ${i}`, countryCode: 'EG', coversWholeCountry: true, baseLatitude: 30 + i * 0.05, baseLongitude: 31, services: { create: [{ categoryId: sc.id }] } } });
    out[`tech${i}`] = t.id;
  }
  await p.customerWallet.upsert({ where: { userId: out.customer }, create: { userId: out.customer, balance: 20000 }, update: { balance: 20000 } });
  const bank = JSON.stringify({ bankName: 'بنك تجريبي', iban: 'TEST-0000', accountNumber: '0000000000', accountName: 'Montra STAGING' });
  await p.systemSetting.upsert({ where: { key: 'platform_bank_details' }, update: { value: bank }, create: { key: 'platform_bank_details', value: bank } });
  console.log(JSON.stringify(out));
})().catch(e => { console.error(e.message); process.exit(1); }).finally(() => p.$disconnect());
