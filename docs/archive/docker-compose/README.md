# Docker Compose Archive

هذا المجلد يحتوي على ملفات docker-compose القديمة التي تم استبدالها.

## الملفات المؤرشفة

- **docker-compose.prod.yml** - ملف قديم للإنتاج (استُبدل بـ docker-compose.yml مع TAG variable)
- **docker-compose.test.yml** - ملف قديم للاختبار (استُبدل بـ docker-compose.yml مع TAG variable)

## الملفات الحالية

- **docker-compose.yml** - للإنتاج والاختبار (يستخدم TAG environment variable)
- **docker-compose.dev.yml** - للتطوير المحلي مع Hot Reload

## ملاحظات

- الملفات المؤرشفة محفوظة للرجوع إليها فقط
- لا يُنصح باستخدامها في الإنتاج
- docker-compose.yml الحالي يدعم كل من prod و test عبر TAG variable

