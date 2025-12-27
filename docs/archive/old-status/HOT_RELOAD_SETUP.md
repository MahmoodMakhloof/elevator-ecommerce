# Hot Reload Setup للتطوير السريع

## المشكلة
عند التطوير، كل تغيير يحتاج rebuild كامل للـ Docker images مما يأخذ وقت طويل.

## الحل: استخدام Docker Compose Development Mode

### 1. إضافة Migrations إلى Git

تم إصلاح `.gitignore` لإزالة `prisma/migrations` من الـ ignore. الآن يجب إضافة migrations إلى Git:

```bash
cd backend
git add prisma/migrations
git commit -m "Add Prisma migrations to repository"
```

### 2. استخدام Development Mode

استخدم `docker-compose.dev.yml` للتطوير مع hot reload:

```bash
# Start development environment
docker compose -f docker-compose.dev.yml up

# أو في الخلفية
docker compose -f docker-compose.dev.yml up -d
```

### 3. كيف يعمل Hot Reload؟

#### Backend:
- ✅ Volume mount: `./backend/src:/app/src`
- ✅ Volume mount: `./backend/prisma:/app/prisma`
- ✅ Command: `npm run start:dev` (NestJS watch mode)
- أي تغيير في `backend/src` يعيد تشغيل الـ server تلقائياً

#### Frontend (Client/Trader/Admin):
- ✅ Volume mounts للـ source code
- ✅ Command: `npm run dev` (Next.js dev mode)
- أي تغيير في الكود يعيد التحميل تلقائياً في المتصفح

### 4. Workflow للتطوير

```bash
# 1. Start development environment
docker compose -f docker-compose.dev.yml up

# 2. في terminal آخر، عدل الكود
# التغييرات ستظهر فوراً بدون rebuild!

# 3. للتوقف
docker compose -f docker-compose.dev.yml down
```

### 5. Production Deploy

للـ production، استخدم الـ workflow العادي:
- الـ migrations موجودة الآن في Git
- Docker build سيأخذ migrations من Git
- `prisma migrate deploy` سيعمل بشكل صحيح

### 6. نصائح إضافية

#### للـ Backend فقط:
```bash
# في terminal منفصل
cd backend
npm run start:dev
# أو
npm run start:debug  # للـ debugging
```

#### للـ Frontend فقط:
```bash
# Client
cd frontend-client
npm run dev

# Trader
cd frontend-trader
npm run dev

# Admin
cd frontend-admin
npm run dev
```

### 7. Troubleshooting

**المشكلة**: التغييرات لا تظهر
- تأكد من أن الـ volumes mount بشكل صحيح
- تحقق من `docker compose -f docker-compose.dev.yml ps`
- أعد تشغيل: `docker compose -f docker-compose.dev.yml restart <service-name>`

**المشكلة**: Ports مشغولة
- أوقف الـ services الأخرى: `docker compose down`
- أو غير الـ ports في `docker-compose.dev.yml`

### 8. الفرق بين Dev و Prod

| Feature | Dev Mode | Prod Mode |
|---------|----------|-----------|
| Hot Reload | ✅ نعم | ❌ لا |
| Build Time | ⚡ سريع (no build) | 🐌 بطيء (full build) |
| Source Maps | ✅ كامل | ⚠️ محدود |
| Performance | ⚠️ أبطأ | ✅ أسرع |
| Debugging | ✅ أسهل | ⚠️ أصعب |

### 9. Best Practices

1. **استخدم Dev Mode للتطوير اليومي**
2. **استخدم Prod Mode للاختبار النهائي قبل Deploy**
3. **أضف migrations إلى Git دائماً**
4. **اختبر migrations محلياً قبل Push**

