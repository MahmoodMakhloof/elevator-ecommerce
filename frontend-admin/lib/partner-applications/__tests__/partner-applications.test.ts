import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createAccountHref, notesWithRejection, readPartnerPrefill, toWhatsAppNumber, whatsAppHref,
  PARTNER_NOTES_MAX, type PartnerApplication,
} from "../index";
import { arabicLabel } from "../../i18n";
import { getStatusTone } from "../../status/status-tones";

const app: PartnerApplication = {
  id: "app-1", reference: "PA-7K2Q9X", kind: "SUPPLIER",
  companyName: "شركة النور", contactName: "أحمد علي", phone: "01012345678", email: null,
  governorate: "القاهرة", city: "مدينة نصر", commercialRecord: "12345", specialties: null, message: null,
  status: "NEW", adminNotes: null, reviewedAt: null, reviewedBy: null,
  createdAt: "2026-10-01T10:00:00Z", updatedAt: "2026-10-01T10:00:00Z",
};

test("Egyptian mobiles become wa.me numbers", () => {
  assert.equal(toWhatsAppNumber("01012345678"), "201012345678");
  assert.equal(toWhatsAppNumber("٠١٠١٢٣٤٥٦٧٨"), "201012345678");
  assert.equal(toWhatsAppNumber("010 1234-5678"), "201012345678");
  assert.equal(toWhatsAppNumber("+201012345678"), "201012345678");
  assert.equal(toWhatsAppNumber("00201012345678"), "201012345678");
  assert.equal(toWhatsAppNumber(""), null);
  assert.equal(whatsAppHref("01012345678"), "https://wa.me/201012345678");
  assert.equal(whatsAppHref(null), null);
});

test("create link picks the page by kind and round-trips the prefill", () => {
  const supplier = createAccountHref(app);
  assert.ok(supplier.startsWith("/dashboard/traders/new?"));
  const factory = createAccountHref({ ...app, kind: "CABIN_FACTORY" });
  assert.ok(factory.startsWith("/dashboard/cabin-manufacturers/new?"));

  const params = new URLSearchParams(supplier.split("?")[1]);
  assert.equal(params.has("email"), false, "null fields are left out");
  const prefill = readPartnerPrefill(params);
  assert.equal(prefill.applicationId, "app-1");
  assert.equal(prefill.source, "PA-7K2Q9X");
  assert.deepEqual(prefill.defaults, {
    name: "أحمد علي", phone: "01012345678", companyName: "شركة النور",
    city: "مدينة نصر", governorate: "القاهرة", commercialRecord: "12345",
  });
});

test("prefill never carries a password and is empty without params", () => {
  const prefill = readPartnerPrefill(new URLSearchParams("password=secret&name=x"));
  assert.deepEqual(prefill.defaults, { name: "x" });
  assert.equal(prefill.applicationId, null);
  assert.deepEqual(readPartnerPrefill(new URLSearchParams()).defaults, {});
});

test("rejection reason is appended to notes within the cap", () => {
  assert.equal(notesWithRejection(null, " مش متخصص "), "سبب الرفض: مش متخصص");
  assert.equal(notesWithRejection("اتكلمنا معاه", "بعيد"), "اتكلمنا معاه\nسبب الرفض: بعيد");
  assert.equal(notesWithRejection("x".repeat(2000), "y").length, PARTNER_NOTES_MAX);
});

test("statuses, kinds and the notification type have Arabic labels and tones", () => {
  for (const v of ["NEW", "CONTACTED", "APPROVED", "REJECTED", "SUPPLIER", "CABIN_FACTORY", "PARTNER_APPLICATION_SUBMITTED"]) {
    assert.match(arabicLabel(v), /[؀-ۿ]/, v);
  }
  assert.equal(getStatusTone("NEW"), "warning");
  assert.equal(getStatusTone("CONTACTED"), "info");
  assert.equal(getStatusTone("APPROVED"), "success");
  assert.equal(getStatusTone("REJECTED"), "danger");
});
