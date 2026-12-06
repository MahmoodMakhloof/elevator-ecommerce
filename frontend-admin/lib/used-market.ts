/**
 * USED-MARKET — admin calls for سوق المستعمل (backend/src/used-market,
 * /admin/used/*) and Arabic labels. Moderation, safety approvals, reports,
 * seller mute, wanted ads, reviews, KPIs.
 */
import { apiClient } from "@/lib/api/client";

const enc = encodeURIComponent;
type Q = Record<string, string | number | boolean | undefined>;

export const usedAdminApi = {
  listings: (params: Q) => apiClient.get("/admin/used/listings", { params }),
  listing: (id: string) => apiClient.get(`/admin/used/listings/${enc(id)}`),
  approve: (id: string) => apiClient.post(`/admin/used/listings/${enc(id)}/approve`),
  reject: (id: string, reason: string) => apiClient.post(`/admin/used/listings/${enc(id)}/reject`, { reason }),
  hide: (id: string, reason: string) => apiClient.post(`/admin/used/listings/${enc(id)}/hide`, { reason }),
  unhide: (id: string) => apiClient.post(`/admin/used/listings/${enc(id)}/unhide`),
  fraud: (id: string, reason: string, muteSeller: boolean) => apiClient.post(`/admin/used/listings/${enc(id)}/fraud`, { reason, muteSeller }),
  feature: (id: string, days: number) => apiClient.post(`/admin/used/listings/${enc(id)}/feature`, { days }),
  muted: () => apiClient.get("/admin/used/sellers/muted"),
  mute: (userId: string, reason: string, until?: string) => apiClient.post(`/admin/used/sellers/${enc(userId)}/mute`, { reason, until }),
  unmute: (userId: string) => apiClient.post(`/admin/used/sellers/${enc(userId)}/unmute`),
  wanted: (params: Q) => apiClient.get("/admin/used/wanted", { params }),
  hideWanted: (id: string, reason: string) => apiClient.post(`/admin/used/wanted/${enc(id)}/hide`, { reason }),
  unhideWanted: (id: string) => apiClient.post(`/admin/used/wanted/${enc(id)}/unhide`),
  reviews: (params: Q) => apiClient.get("/admin/used/reviews", { params }),
  reviewVisibility: (id: string, isPublic: boolean) => apiClient.patch(`/admin/used/reviews/${enc(id)}/visibility`, { isPublic }),
  reports: (params: Q) => apiClient.get("/admin/used/reports", { params }),
  resolve: (id: string, body: { action: string; note?: string; muteUntil?: string; reviewId?: string }) => apiClient.post(`/admin/used/reports/${enc(id)}/resolve`, body),
  kpis: (params: Q) => apiClient.get("/admin/used/kpis", { params }),
  categories: () => apiClient.get("/admin/used/categories"),
  createCategory: (body: Partial<UsedCategoryRow>) => apiClient.post("/admin/used/categories", body),
  updateCategory: (id: string, body: Partial<UsedCategoryRow>) => apiClient.patch(`/admin/used/categories/${enc(id)}`, body),
  reorderCategories: (ids: string[]) => apiClient.post("/admin/used/categories/reorder", { ids }),
  deleteCategory: (id: string) => apiClient.delete(`/admin/used/categories/${enc(id)}`),
  /** A 5-minute link to a private document (inspection certificate). */
  fileLink: async (url: string) => {
    const name = url.slice(url.lastIndexOf("/") + 1);
    const r = (await apiClient.post(`/market/files/${enc(name)}/link`)) as { path: string };
    const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";
    return `${base}${r.path}`;
  },
};

export const USED_CONDITION: Record<string, string> = {
  WORKING_TESTED: "تعمل ومجرّبة",
  NEEDS_SERVICE: "تحتاج صيانة",
  FOR_PARTS: "للتفكيك",
  NEW_SURPLUS: "جديدة (فائض)",
};
export const USED_STATUS: Record<string, string> = {
  PENDING_REVIEW: "بانتظار المراجعة",
  ACTIVE: "نشط",
  RESERVED: "محجوز",
  SOLD: "مباع",
  EXPIRED: "منتهي",
  REJECTED: "مرفوض",
  HIDDEN: "مخفي",
  FRAUD: "احتيال",
};
export const USED_SELLER_KIND: Record<string, string> = { TRADER: "تاجر", FACTORY: "مصنع", COMPANY: "شركة", TECHNICIAN: "فني", INDIVIDUAL: "فرد" };
export const USED_REPORT_TARGET: Record<string, string> = { LISTING: "إعلان", SELLER: "بائع", WANTED: "إعلان مطلوب" };

export interface UsedCategoryRow {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  icon: string | null;
  safetyCritical: boolean;
  sortOrder: number;
  isActive: boolean;
  listingsCount?: number;
}

export interface UsedSellerInfo {
  userId: string;
  name: string;
  kind: string;
  verified: boolean;
  rating: number;
  ratingCount: number;
  muted: boolean;
}

export interface UsedAdminListing {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  categoryId: string;
  category: { id: string; nameAr: string; nameEn: string; safetyCritical: boolean } | null;
  safetyCritical: boolean;
  safetyFlag?: boolean;
  /** A photo identical (same bytes) to another seller's listing (COMPLETE-MARKET). */
  duplicateFlag?: boolean;
  duplicateOfId?: string | null;
  brand: string | null;
  model: string | null;
  year: number | null;
  condition: string | null;
  quantity: number;
  priceMode: string;
  price: number | null;
  currency: string;
  countryCode: string;
  city: string | null;
  images: string[];
  documents: Array<{ url: string; name: string; size: number; mime: string }>;
  status: string;
  featured: boolean;
  featuredUntil?: string | null;
  createdAt: string;
  expiresAt: string;
  viewsCount?: number;
  revealsCount?: number;
  rejectionReason?: string | null;
  hiddenAt?: string | null;
  hiddenReason?: string | null;
  fraudAt?: string | null;
  seller: UsedSellerInfo | null;
}

export function usedPrice(l: { priceMode: string; price: number | null; currency: string }): string {
  if (l.price == null) return "—";
  const n = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 3 }).format(l.price);
  return `${n} ${l.currency}${l.priceMode === "NEGOTIABLE" ? " · قابل للتفاوض" : ""}`;
}

export function assetSrc(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  try {
    return `${new URL(process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1").origin}${path}`;
  } catch {
    return path;
  }
}
