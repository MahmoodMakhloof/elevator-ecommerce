# 🚀 إعداد بيئة التطوير (Development Environment)

## المتطلبات

- Docker & Docker Compose
- Git

## الإعداد السريع

### 1. إعداد ملفات Environment (اختياري)

إذا كنت تريد استخدام متغيرات بيئة مخصصة، أنشئ ملف `.env` في root directory:

```bash
# .env (اختياري - القيم الافتراضية موجودة في docker-compose.dev.yml)
MYSQL_ROOT_PASSWORD=root
MYSQL_DATABASE=elevator_dev
MYSQL_USER=elevator
MYSQL_PASSWORD=password
JWT_SECRET=dev-secret-key-change-in-production
```

### 2. تشغيل بيئة التطوير

```bash
# تشغيل جميع الـ services
docker compose -f docker-compose.dev.yml up

# أو في الخلفية
docker compose -f docker-compose.dev.yml up -d

# عرض الـ logs
docker compose -f docker-compose.dev.yml logs -f

# إيقاف الـ services
docker compose -f docker-compose.dev.yml down
```

### 3. الوصول إلى الخدمات

بعد التشغيل، يمكنك الوصول إلى:

- **Backend API**: http://localhost:4422/api/v1
- **Swagger Docs**: http://localhost:4422/api-docs
- **Client Frontend**: http://localhost:3001
- **Trader Frontend**: http://localhost:3002
- **Admin Frontend**: http://localhost:3003
- **Landing Page**: http://localhost:3000
- **MySQL**: localhost:3306

### 4. إعداد قاعدة البيانات

```bash
# تشغيل migrations
docker compose -f docker-compose.dev.yml exec backend npx prisma migrate dev

# أو إذا كانت migrations موجودة بالفعل
docker compose -f docker-compose.dev.yml exec backend npx prisma migrate deploy

# فتح Prisma Studio
docker compose -f docker-compose.dev.yml exec backend npx prisma studio
```

## ✨ Hot Reload

### Backend
- أي تغيير في `backend/src/` يعيد تشغيل الـ server تلقائياً
- الـ logs تظهر في terminal

### Frontend
- أي تغيير في الكود يعيد التحميل تلقائياً في المتصفح
- Fast Refresh يعمل تلقائياً

## 🔧 الأوامر المفيدة

### إعادة بناء service معين

```bash
# إعادة بناء backend فقط
docker compose -f docker-compose.dev.yml build backend

# إعادة بناء frontend معين
docker compose -f docker-compose.dev.yml build frontend-client
```

### إعادة تشغيل service

```bash
# إعادة تشغيل backend
docker compose -f docker-compose.dev.yml restart backend

# إعادة تشغيل جميع الـ services
docker compose -f docker-compose.dev.yml restart
```

### عرض الـ logs

```bash
# جميع الـ logs
docker compose -f docker-compose.dev.yml logs -f

# logs لـ service معين
docker compose -f docker-compose.dev.yml logs -f backend
docker compose -f docker-compose.dev.yml logs -f frontend-client
```

### الدخول إلى container

```bash
# Backend
docker compose -f docker-compose.dev.yml exec backend sh

# MySQL
docker compose -f docker-compose.dev.yml exec mysql mysql -u elevator -p
# Password: password
```

### تنظيف البيانات

```bash
# إيقاف وإزالة containers و networks
docker compose -f docker-compose.dev.yml down

# إزالة volumes أيضاً (يحذف قاعدة البيانات!)
docker compose -f docker-compose.dev.yml down -v
```

## 🐛 Troubleshooting

### المشكلة: Ports مشغولة

```bash
# تحقق من الـ ports المستخدمة
lsof -i :4422
lsof -i :3000
lsof -i :3001
lsof -i :3002
lsof -i :3003
lsof -i :3306

# أوقف الـ services الأخرى
docker compose down
```

### المشكلة: التغييرات لا تظهر

```bash
# تأكد من أن volumes mount بشكل صحيح
docker compose -f docker-compose.dev.yml ps

# أعد تشغيل service
docker compose -f docker-compose.dev.yml restart <service-name>
```

### المشكلة: node_modules لا تعمل

```bash
# أعد بناء image
docker compose -f docker-compose.dev.yml build --no-cache <service-name>

# أو احذف volume وأعد البناء
docker compose -f docker-compose.dev.yml down -v
docker compose -f docker-compose.dev.yml up --build
```

### المشكلة: قاعدة البيانات لا تعمل

```bash
# تحقق من حالة MySQL
docker compose -f docker-compose.dev.yml ps mysql

# أعد تشغيل MySQL
docker compose -f docker-compose.dev.yml restart mysql

# تحقق من الـ logs
docker compose -f docker-compose.dev.yml logs mysql
```

## 📝 ملاحظات مهمة

1. **البيانات محفوظة**: قاعدة البيانات محفوظة في volume `mysql_dev_data`
2. **Hot Reload**: يعمل تلقائياً - لا حاجة لإعادة build
3. **Performance**: أبطأ من production لكن مناسب للتطوير
4. **Debugging**: يمكنك استخدام VS Code debugger مع Docker

## 🎯 Workflow المقترح

1. **ابدأ بيئة التطوير**: `docker compose -f docker-compose.dev.yml up`
2. **عدل الكود**: التغييرات تظهر فوراً
3. **اختبر**: استخدم المتصفح/Postman للاختبار
4. **Commit**: عندما تكون راضياً عن التغييرات
5. **Deploy**: استخدم production workflow للـ deploy

## 🔄 الانتقال من Dev إلى Prod

عندما تكون جاهزاً للـ deploy:

```bash
# أوقف dev environment
docker compose -f docker-compose.dev.yml down

# استخدم production workflow
git push origin master
# GitHub Actions سيتولى الباقي
```

