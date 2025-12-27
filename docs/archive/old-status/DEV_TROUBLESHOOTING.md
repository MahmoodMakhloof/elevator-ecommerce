# حل مشاكل بيئة التطوير

## مشكلة: bcrypt build failure

### الخطأ:
```
gyp ERR! find Python Python is not set from command line or npm configuration
```

### الحل:
تم إصلاح `backend/Dockerfile.dev` لإضافة Python و build tools.

إذا استمرت المشكلة:

1. **تأكد من أن Dockerfile.dev محدث**:
```bash
cat backend/Dockerfile.dev
# يجب أن يحتوي على python3 و build-essential
```

2. **أعد بناء image بدون cache**:
```bash
docker compose -f docker-compose.dev.yml build --no-cache backend
```

3. **إذا كان لديك مشاكل في الاتصال بالإنترنت**:
```bash
# استخدم Docker buildx مع network mode
docker buildx build --network=host -f backend/Dockerfile.dev -t backend-dev ./backend
```

## مشكلة: version obsolete warning

### الخطأ:
```
WARN[0000] the attribute `version` is obsolete
```

### الحل:
تم إزالة `version` من `docker-compose.dev.yml`. هذا تحذير فقط ولا يؤثر على الوظيفة.

## مشكلة: service not running

### الخطأ:
```
service "backend" is not running
```

### الحل:
```bash
# تحقق من حالة الـ services
docker compose -f docker-compose.dev.yml ps

# شغل الـ services
docker compose -f docker-compose.dev.yml up -d

# تحقق من الـ logs
docker compose -f docker-compose.dev.yml logs backend
```

## نصائح عامة

### إذا فشل البناء:
1. امسح الـ cache: `docker compose -f docker-compose.dev.yml build --no-cache`
2. تحقق من الاتصال بالإنترنت
3. تأكد من أن Docker Desktop يعمل

### للـ ARM64 (Apple Silicon):
إذا كنت على Mac M1/M2، تأكد من استخدام:
- `node:20-slim` (ليس alpine) - ✅ تم
- Python3 و build tools - ✅ تم

### بديل سريع:
إذا استمرت المشاكل، يمكنك تشغيل Backend محلياً بدون Docker:

```bash
cd backend
npm install
npx prisma generate
npm run start:dev
```

ثم استخدم Docker فقط للـ frontend و MySQL.

