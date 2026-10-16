/**
 * The four pillars shown in the home hero, in display order. Routes only —
 * the illustration for each lives in
 * `components/home/illustrations/CoreServiceArt.tsx`, keyed by `id`.
 */
export type CoreServiceId = "parts" | "installation" | "maintenance" | "cabin";

export interface CoreService {
  id: CoreServiceId;
  href: string;
  title: { ar: string; en: string };
  hint: { ar: string; en: string };
}

export const CORE_SERVICES: CoreService[] = [
  {
    id: "parts",
    // The customer picks a category first (owner's call, 2026-10-16).
    href: "/categories",
    title: { ar: "توريد قطع غيار", en: "Spare parts supply" },
    hint: { ar: "قطع أصلية بأسعار واضحة", en: "Genuine parts, clear prices" },
  },
  {
    id: "installation",
    href: "/services/installation",
    title: { ar: "تركيب مصعد جديد", en: "New elevator installation" },
    hint: { ar: "معاينة وعرض سعر وتركيب بضمان", en: "Survey, quote and install under warranty" },
  },
  {
    id: "maintenance",
    href: "/services/maintenance",
    title: { ar: "الصيانة", en: "Maintenance" },
    hint: { ar: "صيانة دورية وإصلاح أعطال", en: "Scheduled maintenance and repairs" },
  },
  {
    id: "cabin",
    href: "/studio",
    title: { ar: "صمّم واطلب كابينتك", en: "Design and order your cabin" },
    hint: { ar: "شوفها قدامك واعرف سعرها", en: "See it live and get its price" },
  },
];
