import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arabicLabel, arabicName, arabicErrorCode, arabicErrorMessage, apiErrorText, arabicSetting, arabicDeletionReason, arabicSystemText } from "../index";
import { formatCurrency, formatDate } from "../../utils";

test("all persisted API enum values have Arabic display labels", () => {
  const schema = readFileSync(new URL("../../../../backend/prisma/schema.prisma", import.meta.url), "utf8");
  for (const block of schema.matchAll(/enum \w+ \{([^}]+)\}/g)) {
    for (const line of block[1].split("\n")) {
      const value = line.match(/^\s*([A-Z][A-Z_0-9]*)\b/)?.[1];
      if (value) assert.match(arabicLabel(value), /[\u0600-\u06ff]/, value);
    }
  }
  assert.equal(arabicLabel("PENDING"), "قيد الانتظار");
  assert.equal(arabicLabel("future_value"), "future_value");
});

test("API errors and arrays are readable in Arabic", () => {
  assert.equal(arabicErrorMessage("Invalid credentials", 401), "البريد الإلكتروني أو كلمة المرور غير صحيحة");
  assert.equal(arabicErrorMessage("رسالة من الخادم", 400), "رسالة من الخادم");
  assert.match(arabicErrorMessage(["email must be an email", "password should not be empty"], 400), /البريد الإلكتروني.*كلمة المرور/);
  assert.match(arabicErrorMessage("Internal server error", 500), /الخادم/);
  assert.match(arabicErrorMessage("Network Error"), /الاتصال/);
});

test("settings keys and deletion blockers are translated without modifying data", () => {
  assert.equal(arabicSetting("commission_rate", "Commission Rate").label, "نسبة العمولة");
  assert.equal(arabicDeletionReason("used in orders, BOMs, supplier listings"), "مرتبط بـ: طلبات، قوائم مواد، عروض موردين");
  assert.equal(arabicDeletionReason("سبب بالعربي"), "سبب بالعربي");
});

test("dates and whole-pound currency use Arabic formatting", () => {
  assert.match(formatCurrency(75), /ج/);
  assert.ok(!formatCurrency(75).includes("٫٠٠"));
  assert.match(formatDate(new Date("2026-09-16T12:00:00Z")), /[\u0600-\u06ff]/);
});


test("generated activity and notification text preserves names and identifiers", () => {
  assert.equal(arabicSystemText('Order #ABC-123 status changed from PENDING to SHIPPED'), 'تغيرت حالة الطلب ABC-123 من قيد الانتظار إلى تم الشحن');
  assert.equal(arabicSystemText('Item "Otis Motor" created'), 'تم إنشاء صنف «Otis Motor»');
  assert.equal(arabicSystemText('Order #123 from أحمد'), 'طلب جديد رقم 123 من أحمد');
  assert.equal(arabicSystemText('ملاحظة المستخدم'), 'ملاحظة المستخدم');
  assert.equal(arabicSystemText(undefined), '');
});


test("seeded and managed system settings have Arabic titles and descriptions", () => {
  const seed = readFileSync(new URL("../../../../backend/prisma/seed.ts", import.meta.url), "utf8");
  const source = seed.split('const systemSettings = [')[1].split('for (const setting of systemSettings)')[0];
  const service = readFileSync(new URL("../../../../backend/src/admin/admin.service.ts", import.meta.url), "utf8");
  const keys = [
    ...Array.from(source.matchAll(/key: "([^"]+)"/g), (match) => match[1]),
    ...Array.from(service.matchAll(/upsertSetting\(\s*"([^"]+)"/g), (match) => match[1]),
  ];
  assert.ok(keys.length > 20); // sanity: the parse found the settings lists
  for (const key of keys) {
    const setting = arabicSetting(key);
    assert.match(setting.label, /[\u0600-\u06ff]/, key);
    assert.match(setting.description, /[\u0600-\u06ff]/, key);
  }
});

test("catalog names prefer Arabic and fall back to English", () => {
  assert.equal(arabicName({ name: "Safety Equipment", nameAr: "معدات السلامة" }), "معدات السلامة");
  assert.equal(arabicName({ name: "Motors", nameAr: "  " }), "Motors");
  assert.equal(arabicName(null), "غير متاح");
});

test("API error codes carry a reason the admin can act on", () => {
  assert.equal(
    arabicErrorCode("CATEGORY_NOT_LEAF"),
    "القسم الذي اختاره المورّد قسم رئيسي — اختر قسمًا فرعيًا",
  );
  assert.equal(arabicErrorCode("SOMETHING_ELSE"), undefined);
  assert.equal(arabicErrorCode(undefined), undefined);
});

test("apiErrorText reads the server message, then the status, then a connection failure", () => {
  assert.equal(apiErrorText({ response: { data: { message: "الصنف غير موجود" }, status: 404 } }), "الصنف غير موجود");
  assert.equal(apiErrorText({ response: { data: {}, status: 403 } }), "ليس لديك صلاحية لتنفيذ هذا الإجراء");
  assert.match(apiErrorText(new Error("Network Error")), /الاتصال بالخادم/);
  assert.match(apiErrorText(null), /الاتصال بالخادم/);
});
