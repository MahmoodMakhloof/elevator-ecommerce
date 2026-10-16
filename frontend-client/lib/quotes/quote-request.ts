/**
 * Quote requests ("طلب عرض سعر"): when the cart holds a product with no price,
 * the whole cart is sent to the Montra team, who price it by phone and answer
 * with a quote. Matches POST /quote-requests; the backend validates the same rules.
 */

import { z } from "zod";
import { isEgyptianMobile, normalizeEgyptianPhone } from "@/lib/join/digits";

export type QuotePaymentPreference = "BANK_TRANSFER" | "INSTAPAY" | "DEPOSIT";
export const QUOTE_PAYMENT_PREFERENCES: QuotePaymentPreference[] = ["BANK_TRANSFER", "INSTAPAY", "DEPOSIT"];

/** The deposit choice is shown only while the team has deposits switched on (admin settings). */
export function offeredPaymentPreferences(depositEnabled: boolean): QuotePaymentPreference[] {
  return QUOTE_PAYMENT_PREFERENCES.filter((p) => p !== "DEPOSIT" || depositEnabled);
}

export type QuoteStatus =
  | "NEW"
  | "QUOTED"
  | "ACCEPTED"
  | "DECLINED"
  | "PREPARING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export interface QuoteRequestInput {
  items: { itemId: string; quantity: number }[];
  contactName: string;
  phone: string;
  email?: string;
  governorate: string;
  city?: string;
  address: string;
  locationUrl?: string;
  notes?: string;
  paymentPreference: QuotePaymentPreference;
  /** Honeypot — left empty by humans. */
  website?: string;
}

export interface QuoteRequestCreated {
  reference: string;
  token: string;
}

/** How a customer opens a request: link token, reference + mobile, or id when signed in. */
export type QuoteAccess = { token: string } | { reference: string; phone: string } | { id: string };

export interface QuoteView {
  id: string;
  reference: string;
  status: QuoteStatus;
  createdAt: string;
  contactName: string;
  phone: string;
  governorate: string;
  city: string | null;
  address: string;
  paymentPreference: QuotePaymentPreference;
  notes: string | null;
  items: {
    id: string;
    itemId: string | null;
    name: string;
    nameAr: string | null;
    image: string | null;
    quantity: number;
    unitPrice: number | null;
    lineTotal: number | null;
  }[];
  subtotal: number | null;
  shippingFee: number | null;
  total: number | null;
  deliveryDays: number | null;
  validUntil: string | null;
  customerNote: string | null;
  quotedAt: string | null;
  respondedAt: string | null;
  paid: boolean;
  expired: boolean;
  canAccept: boolean;
  canDecline: boolean;
}

export interface MyQuoteRequest {
  id: string;
  reference: string;
  status: QuoteStatus;
  createdAt: string;
  lineCount: number;
  total: number | null;
  expired: boolean;
}

/** A cart line with no price cannot be bought directly. */
export const lineNeedsQuote = (line: { price: number }) => !(line.price > 0);

/** One unpriced line turns the whole cart into a quote request. */
export const cartNeedsQuote = (lines: { price: number }[]) => lines.some(lineNeedsQuote);

const optionalText = (max: number) => z.string().trim().max(max, "tooLong");

export const quoteRequestSchema = z.object({
  contactName: z.string().trim().min(2, "required").max(100, "tooLong"),
  phone: z.string().trim().min(1, "required").refine(isEgyptianMobile, "phone"),
  email: z
    .string()
    .trim()
    .max(191, "tooLong")
    .refine((v) => v === "" || z.string().email().safeParse(v).success, "email"),
  governorate: z.string().trim().min(2, "required").max(60, "tooLong"),
  city: optionalText(80),
  address: z.string().trim().min(5, "address").max(500, "tooLong"),
  locationUrl: z
    .string()
    .trim()
    .max(500, "tooLong")
    .refine((v) => v === "" || /^https:\/\/\S+$/i.test(v), "url"),
  notes: optionalText(1000),
  paymentPreference: z.enum(["BANK_TRANSFER", "INSTAPAY", "DEPOSIT"]),
  website: z.string(),
});

export type QuoteRequestForm = z.input<typeof quoteRequestSchema>;

export const EMPTY_QUOTE_FORM: QuoteRequestForm = {
  contactName: "",
  phone: "",
  email: "",
  governorate: "",
  city: "",
  address: "",
  locationUrl: "",
  notes: "",
  paymentPreference: "BANK_TRANSFER",
  website: "",
};

const orUndefined = (v: string | undefined) => {
  const s = (v ?? "").trim();
  return s === "" ? undefined : s;
};

/** Cart lines + form values → request body. The same item twice is summed. */
export function toQuoteRequestPayload(
  lines: { item: { id: string }; quantity: number }[],
  form: QuoteRequestForm
): QuoteRequestInput {
  const quantities = new Map<string, number>();
  for (const l of lines) quantities.set(l.item.id, (quantities.get(l.item.id) ?? 0) + l.quantity);
  return {
    items: [...quantities].map(([itemId, quantity]) => ({ itemId, quantity })),
    contactName: form.contactName.trim(),
    phone: normalizeEgyptianPhone(form.phone),
    email: orUndefined(form.email),
    governorate: form.governorate.trim(),
    city: orUndefined(form.city),
    address: form.address.trim(),
    locationUrl: orUndefined(form.locationUrl),
    notes: orUndefined(form.notes),
    paymentPreference: form.paymentPreference,
    website: form.website,
  };
}

/** A shared device location as a Google Maps link. */
export function mapsLink(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** "#t=abc" → "abc". The token rides in the fragment so it never reaches a server log. */
export function tokenFromHash(hash: string): string | null {
  const m = /(?:^#|&)t=([A-Za-z0-9_-]{16,100})(?:&|$)/.exec(hash);
  return m ? m[1] : null;
}

export function quoteLink(token: string): string {
  return `/quote/track#t=${token}`;
}

/** Requests sent from this browser, newest first, so a guest can reopen them. */
export const SAVED_QUOTES_KEY = "montra-quote-requests";
export interface SavedQuote {
  reference: string;
  token: string;
  createdAt: string;
}

export function readSavedQuotes(storage: Pick<Storage, "getItem"> | undefined): SavedQuote[] {
  try {
    const raw = storage?.getItem(SAVED_QUOTES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list)
      ? list.filter((q): q is SavedQuote => typeof q?.reference === "string" && typeof q?.token === "string")
      : [];
  } catch {
    return [];
  }
}

export function saveQuote(storage: Pick<Storage, "getItem" | "setItem"> | undefined, quote: SavedQuote) {
  try {
    const list = [quote, ...readSavedQuotes(storage).filter((q) => q.reference !== quote.reference)].slice(0, 20);
    storage?.setItem(SAVED_QUOTES_KEY, JSON.stringify(list));
  } catch {
    // Private mode / storage full: the customer still has the link on screen.
  }
}

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, { ar: string; en: string }> = {
  NEW: { ar: "بنسعّر طلبك", en: "Being priced" },
  QUOTED: { ar: "عرض السعر جاهز", en: "Quote ready" },
  ACCEPTED: { ar: "موافق عليه", en: "Accepted" },
  DECLINED: { ar: "مرفوض", en: "Declined" },
  PREPARING: { ar: "جاري التجهيز", en: "Preparing" },
  SHIPPED: { ar: "في الطريق", en: "On the way" },
  DELIVERED: { ar: "اتسلّم", en: "Delivered" },
  CANCELLED: { ar: "ملغي", en: "Cancelled" },
};

export const PAYMENT_PREFERENCE_LABEL: Record<QuotePaymentPreference, { ar: string; en: string; hint: { ar: string; en: string } }> = {
  BANK_TRANSFER: {
    ar: "تحويل بنكي",
    en: "Bank transfer",
    hint: { ar: "تحوّل على حساب مونترا بعد الموافقة على العرض", en: "Transfer to Montra's account after accepting the quote" },
  },
  INSTAPAY: {
    ar: "إنستاباي",
    en: "InstaPay",
    hint: { ar: "تحويل فوري على حساب مونترا", en: "Instant transfer to Montra's account" },
  },
  DEPOSIT: {
    ar: "عربون والباقي عند الاستلام",
    en: "Deposit, balance on delivery",
    hint: { ar: "تحوّل عربون، والباقي تدفعه وإنت بتستلم", en: "Transfer a deposit and pay the balance when it arrives" },
  },
};
