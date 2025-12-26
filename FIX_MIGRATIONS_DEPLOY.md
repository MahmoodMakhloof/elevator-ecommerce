# حل مشكلة Migrations في Production

## المشكلة
الـ migrations لا توجد في Docker container رغم وجودها محلياً لأنها كانت في `.gitignore`.

## الحل السريع

### الخطوة 1: إضافة Migrations إلى Git

```bash
# من root directory
cd backend

# إضافة migrations إلى Git
git add prisma/migrations/

# Commit
git commit -m "Add Prisma migrations to repository"

# Push
git push origin master
```

### الخطوة 2: إعادة Build و Deploy

بعد الـ push، الـ GitHub Actions سيعيد build الـ Docker image مع migrations.

## الحل الدائم: استخدام Hot Reload للتطوير

### للتطوير اليومي (بدون rebuild):

```bash
# استخدم docker-compose.dev.yml
docker compose -f docker-compose.dev.yml up

# الآن أي تغيير في الكود سيظهر فوراً بدون rebuild!
```

### للـ Production:

```bash
# استخدم docker-compose.prod.yml (العادي)
docker compose -f docker-compose.prod.yml up -d
```

## ملاحظات مهمة

1. **Migrations يجب أن تكون في Git دائماً** ✅
2. **استخدم Dev Mode للتطوير** ⚡ (أسرع بكثير)
3. **استخدم Prod Mode للاختبار النهائي** 🚀

## التحقق من أن Migrations موجودة

```bash
# في Docker container
docker compose exec backend ls -la prisma/migrations

# يجب أن ترى جميع الـ migrations
```

## إذا استمرت المشكلة

إذا كانت migrations لا تزال غير موجودة بعد rebuild:

1. تحقق من أن `.gitignore` لا يحتوي على `prisma/migrations`
2. تأكد من أن migrations موجودة في Git: `git ls-files backend/prisma/migrations`
3. أعد build الـ image يدوياً إذا لزم الأمر

