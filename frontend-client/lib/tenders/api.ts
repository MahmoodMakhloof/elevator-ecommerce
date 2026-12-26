import axios from "axios";
import { trackLead } from "@/lib/analytics/track";
import type {
  BidInput,
  BidderTender,
  BrowseRow,
  CreateTenderInput,
  Eligibility,
  Fees,
  MyTenderRow,
  OwnerTender,
  ParticipationRow,
  PayMethod,
  PayResult,
  TenderFile,
  TenderItemInput,
  TenderPayment,
  TenderProgress,
} from "./types";

const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

/**
 * Tenders API. Own axios instance with the storefront's session settings
 * (cookie + X-Montra-App: client), so this module does not touch the shared
 * ApiClient class.
 */
const http = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "client" },
});

http.interceptors.response.use(
  (r) => r,
  (error) => {
    if (error?.response?.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    }
    return Promise.reject(error);
  },
);

const enc = encodeURIComponent;

/**
 * The DTOs whitelist only these fields (forbidNonWhitelisted): an uploaded
 * file's `id`, or extra item fields, would make the request a 400.
 */
const fileBody = (f: TenderFile) => ({ url: f.url, name: f.name, size: f.size, mime: f.mime });
const itemBody = (i: TenderItemInput) => ({
  ...(i.itemId ? { itemId: i.itemId } : {}),
  name: i.name,
  ...(i.specs ? { specs: i.specs } : {}),
  quantity: i.quantity,
  ...(i.unit ? { unit: i.unit } : {}),
});
function tenderBody<T extends { attachments?: TenderFile[]; items?: TenderItemInput[] }>(input: T): T {
  return {
    ...input,
    ...(input.attachments ? { attachments: input.attachments.map(fileBody) } : {}),
    ...(input.items ? { items: input.items.map(itemBody) } : {}),
  };
}
type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export const tendersApi = {
  // customer
  create: async (input: CreateTenderInput): Promise<OwnerTender> => {
    const { data } = await http.post("/tenders", tenderBody(input));
    trackLead("tender");
    return data;
  },
  mine: async (page = 1): Promise<Paged<MyTenderRow>> => (await http.get("/tenders/mine", { params: { page } })).data,
  fees: async (countryCode: string): Promise<Fees> => (await http.get("/tenders/fees", { params: { countryCode } })).data,
  get: async (id: string): Promise<OwnerTender> => (await http.get(`/tenders/${enc(id)}`)).data,
  update: async (id: string, input: Partial<CreateTenderInput>): Promise<OwnerTender> => (await http.patch(`/tenders/${enc(id)}`, tenderBody(input))).data,
  pay: async (id: string, method: PayMethod): Promise<PayResult & { tender: OwnerTender }> => (await http.post(`/tenders/${enc(id)}/pay`, { method })).data,
  close: async (id: string): Promise<OwnerTender> => (await http.post(`/tenders/${enc(id)}/close`)).data,
  cancel: async (id: string, reason?: string): Promise<OwnerTender> => (await http.post(`/tenders/${enc(id)}/cancel`, { reason })).data,
  award: async (id: string, bidId: string): Promise<OwnerTender> => (await http.post(`/tenders/${enc(id)}/award`, { bidId })).data,
  review: async (id: string, rating: number, comment?: string) => (await http.post(`/tenders/${enc(id)}/review`, { rating, comment })).data,
  /** «المشروع ماشي؟» (owner, after the award). */
  progress: async (id: string, status: TenderProgress): Promise<OwnerTender> => (await http.post(`/tenders/${enc(id)}/progress`, { status })).data,
  submitReceipt: async (paymentId: string, proofImageUrl: string): Promise<TenderPayment> =>
    (await http.post(`/tenders/payments/${enc(paymentId)}/receipt`, { proofImageUrl })).data,
  cancelPayment: async (paymentId: string) => (await http.post(`/tenders/payments/${enc(paymentId)}/cancel`)).data,

  // bidders
  eligibility: async (): Promise<Eligibility> => (await http.get("/bidder/tenders/eligibility")).data,
  browse: async (params: { countryCode?: string; service?: string; page?: number }): Promise<Paged<BrowseRow> & { countryCode: string | null }> =>
    (await http.get("/bidder/tenders", { params })).data,
  participations: async (): Promise<{ items: ParticipationRow[] }> => (await http.get("/bidder/tenders/mine")).data,
  bidderGet: async (id: string): Promise<BidderTender> => (await http.get(`/bidder/tenders/${enc(id)}`)).data,
  join: async (id: string, method: PayMethod): Promise<PayResult & { detail: BidderTender }> => (await http.post(`/bidder/tenders/${enc(id)}/join`, { method })).data,
  bid: async (id: string, input: BidInput): Promise<BidderTender> => (await http.put(`/bidder/tenders/${enc(id)}/bid`, { ...input, ...(input.attachments ? { attachments: input.attachments.map(fileBody) } : {}) })).data,
  withdraw: async (id: string): Promise<BidderTender> => (await http.post(`/bidder/tenders/${enc(id)}/bid/withdraw`)).data,
  /** Winner: «المشروع ماشي؟» and the rating of the customer (customer reliability). */
  bidderProgress: async (id: string, status: TenderProgress): Promise<BidderTender> => (await http.post(`/bidder/tenders/${enc(id)}/progress`, { status })).data,
  rateCustomer: async (id: string, rating: number, comment?: string): Promise<BidderTender> => (await http.post(`/bidder/tenders/${enc(id)}/rate-customer`, { rating, comment })).data,

  // files
  upload: async (file: File): Promise<TenderFile> => {
    const fd = new FormData();
    fd.append("file", file);
    return (await http.post("/tender-files", fd, { headers: { "Content-Type": undefined }, timeout: 180_000 })).data;
  },
  /** A 5-minute signed link for a private file. */
  fileLink: async (url: string): Promise<{ url: string; name: string }> => {
    const name = url.split("?")[0].split("/").pop() ?? "";
    return (await http.post(`/tender-files/${enc(name)}/link`)).data;
  },
  /** Uploads a file fetched from our API (e.g. the BOM sheet when the prefill could not store it). */
  uploadFromApi: async (downloadPath: string, name: string, mime: string): Promise<TenderFile> => {
    const res = await http.get(downloadPath.replace(/^\/api\/v1/, ""), { responseType: "blob" });
    const file = new File([res.data as Blob], name, { type: mime });
    return tendersApi.upload(file);
  },
};
