/**
 * USED-MARKET — calls to backend/src/used-market (same file in frontend-client
 * and frontend-trader; the session comes from ./adapter).
 */
import { API_BASE, usedHttp } from "./adapter";
import type {
  BrowseQuery,
  Contact,
  ContactRow,
  UsedDealOutcome,
  Eligibility,
  Listing,
  ListingBuyer,
  ListingInput,
  ListingStatus,
  Meta,
  Page,
  ReportReason,
  SellerPage,
  SoldDetails,
  UsedCategory,
  UsedFile,
  Wanted,
  WantedInput,
} from "./types";

const get = async <T,>(path: string, params?: Record<string, unknown>) => (await usedHttp.get<T>(path, { params })).data;
const post = async <T,>(path: string, body?: unknown) => (await usedHttp.post<T>(path, body)).data;

export interface GeoCountry { code: string; nameAr: string; nameEn: string; currency: string; currencyDecimals: number }
export interface GeoRegion { id: string; nameAr: string; nameEn: string }

export const usedApi = {
  countries: () => get<GeoCountry[]>("/geo/countries"),
  regions: (code: string) => get<GeoRegion[]>(`/geo/countries/${encodeURIComponent(code)}/regions`),
  categories: () => get<UsedCategory[]>("/used/categories"),
  meta: () => get<Meta>("/used/meta"),
  browse: (q: BrowseQuery = {}) => get<Page<Listing>>("/used/listings", q as Record<string, unknown>),
  listing: (id: string) => get<Listing>(`/used/listings/${id}`),
  sellerPage: (userId: string) => get<SellerPage>(`/used/sellers/${userId}`),
  eligibility: () => get<Eligibility>("/used/me/eligibility"),
  mine: (q: { status?: ListingStatus; page?: number; limit?: number } = {}) =>
    get<Page<Listing> & { counts: Partial<Record<ListingStatus, number>> }>("/used/me/listings", q),
  favorites: (page = 1) => get<Page<Listing>>("/used/me/favorites", { page, limit: 30 }),
  contacts: (page = 1) => get<Page<ContactRow>>("/used/me/contacts", { page, limit: 30 }),
  create: (input: ListingInput) => post<Listing>("/used/listings", input),
  update: async (id: string, input: Partial<ListingInput>) => (await usedHttp.patch<Listing>(`/used/listings/${id}`, input)).data,
  setStatus: (id: string, status: "ACTIVE" | "RESERVED" | "SOLD", sold?: SoldDetails) =>
    post<Listing>(`/used/listings/${id}/status`, { status, ...(status === "SOLD" && sold ? sold : {}) }),
  /** People who revealed my number on this listing: the «لمن بعت؟» choices of «تم البيع». */
  buyers: (id: string) => get<{ items: ListingBuyer[] }>(`/used/me/listings/${id}/buyers`),
  renew: (id: string) => post<Listing>(`/used/listings/${id}/renew`),
  remove: async (id: string) => (await usedHttp.delete(`/used/listings/${id}`)).data,
  favorite: (id: string) => post<{ favorite: boolean }>(`/used/listings/${id}/favorite`),
  unfavorite: async (id: string) => (await usedHttp.delete<{ favorite: boolean }>(`/used/listings/${id}/favorite`)).data,
  contact: (id: string) => post<Contact>(`/used/listings/${id}/contact`),
  review: (revealId: string, rating: number, comment?: string) => post<{ ok: true; counted: boolean }>(`/used/reveals/${revealId}/review`, { rating, comment }),
  /** «اشتريت الإعلان ده؟» — the buyer's answer after a reveal (amount optional, listing currency). */
  answerDeal: (revealId: string, input: { outcome: UsedDealOutcome; amount?: number }) => post<{ outcome: UsedDealOutcome }>(`/used/reveals/${revealId}/deal`, input),
  report: (input: { targetType: "LISTING" | "SELLER" | "WANTED"; reason: ReportReason; note?: string; listingId?: string; sellerUserId?: string; wantedId?: string }) =>
    post<{ id: string }>("/used/reports", input),
  uploadImage: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return (await usedHttp.post<{ url: string }>("/upload/image", fd, { headers: { "Content-Type": undefined }, timeout: 180_000 })).data;
  },
  /** Private document (inspection certificate…) through the open-market files. */
  uploadFile: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return (await usedHttp.post<UsedFile>("/market/files", fd, { headers: { "Content-Type": undefined }, timeout: 180_000 })).data;
  },
  /** A 5-minute plain link to a private file. */
  fileLink: async (url: string) => {
    const name = url.slice(url.lastIndexOf("/") + 1);
    const r = (await usedHttp.post<{ path: string }>(`/market/files/${encodeURIComponent(name)}/link`)).data;
    return `${API_BASE}${r.path}`;
  },
  wantedBrowse: (q: { countryCode?: string; categoryId?: string; matching?: boolean; page?: number } = {}) =>
    get<Page<Wanted>>("/used/wanted", { ...q, matching: q.matching ? "1" : undefined, limit: 30 }),
  wantedMine: (page = 1) => get<Page<Wanted>>("/used/wanted/mine", { page, limit: 30 }),
  wanted: (id: string) => get<Wanted>(`/used/wanted/${id}`),
  wantedCreate: (input: WantedInput) => post<Wanted>("/used/wanted", input),
  wantedClose: (id: string) => post<{ ok: true }>(`/used/wanted/${id}/close`),
  wantedReply: (id: string, input: { listingId?: string; note?: string }) => post<{ id: string }>(`/used/wanted/${id}/replies`, input),
  wantedContact: (replyId: string) => post<Contact>(`/used/wanted/replies/${replyId}/contact`),
};

export { assetUrl } from "./asset";

/** The API's localized error message, else `fallback`. */
export function usedError(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: { message?: unknown } } })?.response?.data;
  const m = data?.message;
  if (Array.isArray(m)) return m.filter((x) => typeof x === "string").join(" · ") || fallback;
  return typeof m === "string" && m.trim() ? m : fallback;
}
