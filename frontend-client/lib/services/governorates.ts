/**
 * Egypt's 27 governorates, for the service-booking address step
 * (`ServiceRequest.governorate` is a free-text column on the backend, not an
 * enum — see `backend/src/service-requests/dto/service-request.dto.ts` —
 * so this list only constrains the storefront's <select>, not the DTO).
 *
 * `value` is the canonical Arabic name sent to the backend regardless of the
 * storefront's locale, matching the Arabic-first convention used across the
 * marketplace (addresses, invoices, admin screens).
 */
export interface Governorate {
  value: string;
  ar: string;
  en: string;
}

export const EGYPT_GOVERNORATES: Governorate[] = [
  { value: "القاهرة", ar: "القاهرة", en: "Cairo" },
  { value: "الجيزة", ar: "الجيزة", en: "Giza" },
  { value: "الإسكندرية", ar: "الإسكندرية", en: "Alexandria" },
  { value: "الدقهلية", ar: "الدقهلية", en: "Dakahlia" },
  { value: "البحر الأحمر", ar: "البحر الأحمر", en: "Red Sea" },
  { value: "البحيرة", ar: "البحيرة", en: "Beheira" },
  { value: "الفيوم", ar: "الفيوم", en: "Fayoum" },
  { value: "الغربية", ar: "الغربية", en: "Gharbia" },
  { value: "الإسماعيلية", ar: "الإسماعيلية", en: "Ismailia" },
  { value: "المنوفية", ar: "المنوفية", en: "Monufia" },
  { value: "المنيا", ar: "المنيا", en: "Minya" },
  { value: "القليوبية", ar: "القليوبية", en: "Qalyubia" },
  { value: "الوادي الجديد", ar: "الوادي الجديد", en: "New Valley" },
  { value: "السويس", ar: "السويس", en: "Suez" },
  { value: "أسوان", ar: "أسوان", en: "Aswan" },
  { value: "أسيوط", ar: "أسيوط", en: "Asyut" },
  { value: "بني سويف", ar: "بني سويف", en: "Beni Suef" },
  { value: "بورسعيد", ar: "بورسعيد", en: "Port Said" },
  { value: "دمياط", ar: "دمياط", en: "Damietta" },
  { value: "الشرقية", ar: "الشرقية", en: "Sharqia" },
  { value: "جنوب سيناء", ar: "جنوب سيناء", en: "South Sinai" },
  { value: "كفر الشيخ", ar: "كفر الشيخ", en: "Kafr El Sheikh" },
  { value: "مطروح", ar: "مطروح", en: "Matrouh" },
  { value: "الأقصر", ar: "الأقصر", en: "Luxor" },
  { value: "قنا", ar: "قنا", en: "Qena" },
  { value: "شمال سيناء", ar: "شمال سيناء", en: "North Sinai" },
  { value: "سوهاج", ar: "سوهاج", en: "Sohag" },
];
