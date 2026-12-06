"use client";

/**
 * USED-MARKET — shared pieces of سوق المستعمل on the web (same file in
 * frontend-client and frontend-trader; the app-specific bits come from
 * lib/used/adapter). Plain Tailwind so it renders the same in both apps.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Box, Heart, MapPin, Megaphone, MessagesSquare, ShoppingBag, Star, Tag, Tags, ChevronLeft, ChevronRight } from "lucide-react";
import { assetUrl, usedApi, usedError } from "@/lib/used/api";
import { notify, usedRoutes, useUsedLocale } from "@/lib/used/adapter";
import type { Contact, Listing, ListingStatus, PriceMode, ReportReason, Seller, UsedCategory, UsedFile, Wanted } from "@/lib/used/types";

// ── copy ────────────────────────────────────────────────────────────────────

const CONDITION: Record<string, [string, string]> = {
  WORKING_TESTED: ["تعمل ومجرّبة", "Working, tested"],
  NEEDS_SERVICE: ["تحتاج صيانة", "Needs service"],
  FOR_PARTS: ["للتفكيك / قطع غيار", "For parts"],
  NEW_SURPLUS: ["جديدة (فائض مخزون)", "New (surplus stock)"],
};
const PRICE_MODE: Record<PriceMode, [string, string]> = {
  FIXED: ["سعر ثابت", "Fixed price"],
  NEGOTIABLE: ["قابل للتفاوض", "Negotiable"],
};
const STATUS: Record<ListingStatus, [string, string, string]> = {
  PENDING_REVIEW: ["قيد المراجعة", "In review", "bg-amber-100 text-amber-800"],
  ACTIVE: ["نشط", "Active", "bg-emerald-100 text-emerald-800"],
  RESERVED: ["محجوز", "Reserved", "bg-sky-100 text-sky-800"],
  SOLD: ["مباع", "Sold", "bg-gray-200 text-gray-700"],
  EXPIRED: ["منتهي", "Expired", "bg-gray-200 text-gray-700"],
  REJECTED: ["مرفوض", "Rejected", "bg-red-100 text-red-800"],
};
const SELLER_KIND: Record<string, [string, string]> = {
  TRADER: ["تاجر", "Trader"],
  FACTORY: ["مصنع", "Factory"],
  COMPANY: ["شركة", "Company"],
  TECHNICIAN: ["فني", "Technician"],
  INDIVIDUAL: ["فرد", "Individual"],
};
export const REPORT_REASONS: Record<ReportReason, [string, string]> = {
  MISLEADING: ["معلومات مضللة", "Misleading"],
  FRAUD: ["احتيال", "Fraud"],
  SPAM: ["إزعاج / غير متعلق", "Spam / off-topic"],
  NO_RESPONSE: ["لا يرد", "Does not respond"],
  ABUSIVE: ["إساءة", "Abusive"],
  PROHIBITED: ["محتوى ممنوع", "Prohibited content"],
  OTHER: ["سبب آخر", "Other"],
  ALREADY_SOLD: ["بِيع بالفعل", "Already sold"],
};

/** Bilingual copy helpers (Arabic default, English). */
export function useUsedCopy() {
  const locale = useUsedLocale();
  const ar = locale === "ar";
  const L = (a: string, e: string) => (ar ? a : e);
  const pick = (m: Record<string, [string, string] | [string, string, string]>, k: string | null | undefined) => (k && m[k] ? (ar ? m[k][0] : m[k][1]) : k ?? "");
  const money = (amount: number, currency: string, decimals = 2) => {
    try {
      return new Intl.NumberFormat(ar ? "ar-EG-u-nu-latn" : "en-US", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(amount);
    } catch {
      return `${amount} ${currency}`;
    }
  };
  const date = (iso: string | null | undefined, withTime = false) =>
    iso ? new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(new Date(iso)) : "—";
  const price = (l: { priceMode: PriceMode; price: number | null; currency: string; currencyDecimals: number }) => {
    if (l.price == null) return "—";
    const amount = money(l.price, l.currency, l.currencyDecimals);
    return l.priceMode === "NEGOTIABLE" ? `${amount} · ${pick(PRICE_MODE, "NEGOTIABLE")}` : amount;
  };
  return {
    ar,
    L,
    money,
    date,
    price,
    /** Only the amount (render it LTR); null when the price is on request. */
    amount: (l: { price: number | null; currency: string; currencyDecimals: number }) => (l.price == null ? null : money(l.price, l.currency, l.currencyDecimals)),
    cat: (c: { nameAr: string; nameEn: string } | null | undefined) => (c ? (ar ? c.nameAr : c.nameEn || c.nameAr) : ""),
    condition: (k: string | null | undefined) => pick(CONDITION, k),
    priceMode: (k: string) => pick(PRICE_MODE, k),
    status: (k: string) => pick(STATUS, k),
    sellerKind: (k: string) => pick(SELLER_KIND, k),
    reason: (k: string) => pick(REPORT_REASONS, k),
  };
}

export const CONDITIONS = Object.keys(CONDITION);
export const PRICE_MODES = Object.keys(PRICE_MODE) as PriceMode[];

export const flag = (code: string) =>
  /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "";

/** Active used-market categories (admin order). */
export function useUsedCategories() {
  const [cats, setCats] = useState<UsedCategory[]>([]);
  useEffect(() => {
    usedApi.categories().then(setCats).catch(() => undefined);
  }, []);
  return cats;
}

/** The owner's fast actions: «تم البيع» on a live listing, «إعادة النشر» on a sold/expired one. */
export function OwnerQuickActions({ item, onChanged }: { item: Listing; onChanged: (l: Listing) => void }) {
  const c = useUsedCopy();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<Listing>, done: string) => {
    setBusy(true);
    try {
      onChanged(await fn());
      notify.ok(done);
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر تنفيذ الطلب", "Something went wrong")));
    } finally {
      setBusy(false);
    }
  };
  if (item.status === "ACTIVE" || item.status === "RESERVED") {
    return (
      <button type="button" className={`${btn.primary} w-full`} disabled={busy} onClick={() => void run(() => usedApi.setStatus(item.id, "SOLD"), c.L("عُلّم الإعلان «مباع»", "Marked as sold"))}>
        ✓ {c.L("تم البيع", "Mark as sold")}
      </button>
    );
  }
  if (item.canRenew) {
    return (
      <button type="button" className={`${btn.outline} w-full`} disabled={busy} onClick={() => void run(() => usedApi.renew(item.id), c.L("أُعيد نشر الإعلان", "Republished"))}>
        ↻ {c.L("إعادة النشر", "Republish")}
      </button>
    );
  }
  return null;
}

// ── small pieces ────────────────────────────────────────────────────────────

export const btn = {
  primary: "inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B3B60] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50",
  whatsapp: "inline-flex items-center justify-center gap-2 rounded-lg bg-[#1FAF38] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50",
  outline: "inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50",
  danger: "inline-flex items-center justify-center gap-2 rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50",
  ghost: "inline-flex items-center gap-1 text-sm text-gray-600 hover:underline disabled:opacity-50",
};
export const input = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0B3B60] focus:outline-none";
export const card = "rounded-xl border border-gray-200 bg-white p-4";

export function Pill({ children, tone = "bg-gray-100 text-gray-700" }: { children: React.ReactNode; tone?: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{children}</span>;
}

export function StatusPill({ status }: { status: ListingStatus }) {
  const c = useUsedCopy();
  return <Pill tone={STATUS[status][2]}>{c.status(status)}</Pill>;
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={!!active}
      onClick={onClick}
      className={`whitespace-nowrap rounded-full border px-3 py-1 text-sm ${active ? "border-[#0B3B60] bg-[#0B3B60] text-white" : "border-gray-300 bg-white hover:bg-gray-50"}`}
    >
      {children}
    </button>
  );
}

export function StarsView({ rating }: { rating: number }) {
  const full = Math.round(rating);
  return (
    <span aria-label={`${rating.toFixed(1)} / 5`} className="text-amber-500">
      {"★★★★★".slice(0, full)}
      <span className="text-gray-300">{"★★★★★".slice(full)}</span>
    </span>
  );
}

export function SellerLine({ seller, link = true }: { seller: Seller | null; link?: boolean }) {
  const c = useUsedCopy();
  if (!seller) return null;
  const name = <span className="font-semibold">{seller.name}</span>;
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      {link ? <Link href={usedRoutes.seller(seller.userId)} className="hover:underline">{name}</Link> : name}
      <Pill>{c.sellerKind(seller.kind)}</Pill>
      {seller.verified ? <Pill tone="bg-emerald-100 text-emerald-800">✓ {c.L("موثّق", "Verified")}</Pill> : null}
      {seller.ratingCount ? (
        <span className="text-xs text-gray-600">
          <StarsView rating={seller.rating} /> {seller.rating.toFixed(1)} ({seller.ratingCount})
        </span>
      ) : (
        <span className="text-xs text-gray-500">{c.L("لا تقييمات بعد", "No ratings yet")}</span>
      )}
    </span>
  );
}

/** «مستعمل — تعمل ومجرّبة» (surplus stock is new, so it keeps its own label). */
export function ConditionPill({ condition }: { condition: string | null }) {
  const c = useUsedCopy();
  if (!condition) return null;
  return <Pill>{condition === "NEW_SURPLUS" ? c.condition(condition) : `${c.L("مستعمل", "Used")} — ${c.condition(condition)}`}</Pill>;
}

/** Price: the amount LTR with Latin tabular digits, «قابل للتفاوض» beside it. */
export function UsedPrice({ item, big }: { item: { priceMode: PriceMode; price: number | null; currency: string; currencyDecimals: number }; big?: boolean }) {
  const c = useUsedCopy();
  const amount = c.amount(item);
  if (!amount) return <p className="text-sm text-gray-600">{c.L("السعر عند الطلب", "Price on request")}</p>;
  return (
    <p className="flex flex-wrap items-baseline gap-2">
      <span dir="ltr" className={`font-bold tabular-nums text-gray-900 ${big ? "text-2xl" : "text-base"}`}>{amount}</span>
      {item.priceMode === "NEGOTIABLE" ? <span className="text-xs text-gray-600">{c.priceMode("NEGOTIABLE")}</span> : null}
    </p>
  );
}

/** Seller name + one trust signal: «بائع موثّق», else the rating, else the seller kind. */
export function SellerTrust({ seller }: { seller: Seller | null }) {
  const c = useUsedCopy();
  if (!seller) return null;
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs text-gray-600">
      <span className="truncate">{seller.name}</span>
      {seller.verified ? (
        <Pill tone="bg-emerald-50 text-emerald-800">
          <BadgeCheck aria-hidden className="me-1 h-3.5 w-3.5" strokeWidth={1.75} />
          {c.L("بائع موثّق", "Verified seller")}
        </Pill>
      ) : seller.ratingCount ? (
        <span className="inline-flex items-center gap-1" aria-label={c.L(`التقييم ${seller.rating.toFixed(1)} من ${seller.ratingCount}`, `Rated ${seller.rating.toFixed(1)} by ${seller.ratingCount}`)}>
          <Star aria-hidden className="h-3.5 w-3.5 fill-amber-400 text-amber-400" strokeWidth={1.75} />
          <span dir="ltr" className="tabular-nums">{seller.rating.toFixed(1)} ({seller.ratingCount})</span>
        </span>
      ) : (
        <Pill>{c.sellerKind(seller.kind)}</Pill>
      )}
    </span>
  );
}

/**
 * The one listing card of سوق المستعمل: photo, title, price (LTR, Latin digits),
 * condition chip, location, seller trust. `sellerView` swaps the seller line for
 * the seller's own numbers (views, contacts, buyers who confirmed).
 */
export function ListingCard({ item, showStatus, sellerView }: { item: Listing; showStatus?: boolean; sellerView?: boolean }) {
  const c = useUsedCopy();
  const img = item.images[0];
  const place = [item.city, item.region ? (c.ar ? item.region.nameAr : item.region.nameEn) : null, item.country ? (c.ar ? item.country.nameAr : item.country.nameEn) : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <Link href={usedRoutes.listing(item.id)} className={`${card} flex gap-3 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A6FD8]`}>
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={assetUrl(img)} alt={item.title} className="h-24 w-24 shrink-0 rounded-lg bg-gray-100 object-cover" loading="lazy" />
      ) : (
        <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500" role="img" aria-label={c.L("لا توجد صورة", "No photo")}>
          <Box aria-hidden className="h-7 w-7" strokeWidth={1.75} />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-2 font-semibold">{item.title}</p>
        <UsedPrice item={item} />
        <div className="flex flex-wrap gap-1">
          {showStatus ? <StatusPill status={item.status} /> : null}
          <ConditionPill condition={item.condition} />
          {item.safetyCritical ? <Pill tone="bg-amber-100 text-amber-800">{c.L("قطعة أمان", "Safety part")}</Pill> : null}
          {item.featured ? <Pill tone="bg-sky-100 text-sky-800">{c.L("مميز", "Featured")}</Pill> : null}
        </div>
        {place ? (
          <p className="flex items-center gap-1 truncate text-xs text-gray-600">
            <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span className="truncate">{place}</span>
          </p>
        ) : null}
        {sellerView ? (
          <p className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
            <span className="tabular-nums">
              {c.L(`مشاهدة ${item.viewsCount ?? 0} · تواصل ${item.revealsCount ?? 0}`, `${item.viewsCount ?? 0} views · ${item.revealsCount ?? 0} contacts`)}
            </span>
            {item.confirmedBuyers ? (
              <Pill tone="bg-emerald-50 text-emerald-800">{c.L(`أكّد ${item.confirmedBuyers} مشترٍ الشراء`, `${item.confirmedBuyers} buyer(s) confirmed buying`)}</Pill>
            ) : null}
          </p>
        ) : (
          <SellerTrust seller={item.seller} />
        )}
      </div>
    </Link>
  );
}

// ── the used-market home: two equal paths ──────────────────────────────────

export type UsedSide = "buy" | "sell";

/** «اشترِ مستعملًا» / «بِع قطعتك»: two big equal tabs at the top of the home. */
export function UsedSideSwitch({ value, onChange }: { value: UsedSide; onChange: (s: UsedSide) => void }) {
  const c = useUsedCopy();
  const sides = [
    { key: "buy" as const, Icon: ShoppingBag, title: c.L("اشترِ مستعملًا", "Buy used"), hint: c.L("ابحث وقارن واحفظ ما يناسبك", "Search, compare and save what suits you") },
    { key: "sell" as const, Icon: Tag, title: c.L("بِع قطعتك", "Sell your part"), hint: c.L("اعرض قطعتك ويتواصل معك المشترون", "List your part and buyers contact you") },
  ];
  return (
    <div role="tablist" aria-label={c.L("شراء أو بيع", "Buy or sell")} className="grid grid-cols-2 gap-3">
      {sides.map(({ key, Icon, title, hint }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(key)}
            className={`flex min-h-28 flex-col items-start gap-1 rounded-2xl border-2 p-4 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A6FD8] ${
              active ? "border-[#0A6FD8] bg-[#E7F0FB] text-[#0A5FC2]" : "border-gray-200 bg-white text-gray-900 hover:bg-gray-50"
            }`}
          >
            <Icon aria-hidden className="h-6 w-6" strokeWidth={1.75} />
            <span className="text-base font-semibold">{title}</span>
            <span className="text-sm text-gray-600">{hint}</span>
          </button>
        );
      })}
    </div>
  );
}

const LINK_ICONS = { heart: Heart, megaphone: Megaphone, chats: MessagesSquare, tags: Tags };

/** The side's own screens, one row each (a single card, rows inside). */
export function UsedLinks({ links }: { links: Array<{ href: string; icon: keyof typeof LINK_ICONS; title: string; subtitle?: string; onClick?: (e: React.MouseEvent) => void }> }) {
  const c = useUsedCopy();
  const Chevron = c.ar ? ChevronLeft : ChevronRight;
  return (
    <nav className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
      {links.map((l) => {
        const Icon = LINK_ICONS[l.icon];
        return (
          <Link key={l.href} href={l.href} onClick={l.onClick} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0A6FD8]">
            <Icon aria-hidden className="h-5 w-5 shrink-0 text-[#0A6FD8]" strokeWidth={1.75} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{l.title}</span>
              {l.subtitle ? <span className="block text-sm text-gray-600">{l.subtitle}</span> : null}
            </span>
            <Chevron aria-hidden className="h-4 w-4 shrink-0 text-gray-500" strokeWidth={1.75} />
          </Link>
        );
      })}
    </nav>
  );
}

/** «سوق المستعمل» back link on every used page (to the side the page belongs to). */
export function BackToUsed({ side }: { side?: UsedSide }) {
  const c = useUsedCopy();
  const Chevron = c.ar ? ChevronRight : ChevronLeft;
  return (
    <Link href={side === "sell" ? `${usedRoutes.home}?side=sell` : usedRoutes.home} className="inline-flex min-h-11 items-center gap-1 text-sm text-gray-600 hover:underline">
      <Chevron aria-hidden className="h-4 w-4" strokeWidth={1.75} />
      {c.L("سوق المستعمل", "Used market")}
    </Link>
  );
}

/** Empty state that teaches the next step (one action). */
export function UsedEmpty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-2xl border border-dashed border-gray-300 p-8 text-center">
      <p className="text-lg font-semibold">{title}</p>
      <p className="text-sm text-gray-600">{body}</p>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

export function SafetyNotice() {
  const c = useUsedCopy();
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
      <p className="font-semibold text-amber-800">{c.L("قطعة أمان مستعملة", "Used safety component")}</p>
      <p className="text-amber-900">
        {c.L(
          "قطع الأمان تؤثر مباشرة في سلامة الركاب. لا تركّبها إلا بعد فحصها واعتمادها من فني أو جهة فحص مختصة. راجعت مونترا شهادة الفحص المرفوعة فقط، ولا تضمن حالة القطعة.",
          "Safety components directly affect passenger safety. Install only after a qualified technician or inspection body has checked and approved it. Montra only reviewed the uploaded inspection certificate and does not guarantee the part.",
        )}
      </p>
    </div>
  );
}

export function Disclaimer() {
  const c = useUsedCopy();
  return (
    <p className="text-xs text-gray-500">
      {c.L(
        "مونترا ليست طرفًا في البيع. افحص القطعة بنفسك قبل الدفع، ولا تحوّل مبالغ مقدمًا لبائع لا تعرفه.",
        "Montra is not a party to the sale. Inspect the part before paying and never send money in advance to a seller you do not know.",
      )}
    </p>
  );
}

export function UsedFiles({ files }: { files: UsedFile[] }) {
  const c = useUsedCopy();
  if (!files.length) return null;
  const open = async (f: UsedFile) => {
    try {
      window.open(await usedApi.fileLink(f.url), "_blank", "noopener");
    } catch {
      notify.err(c.L("تعذّر فتح الملف.", "Could not open the file."));
    }
  };
  return (
    <ul className="space-y-1">
      {files.map((f) => (
        <li key={f.url}>
          <button type="button" className={btn.ghost} onClick={() => void open(f)}>
            📄 {f.name}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A centered dialog (no dependency on either app's UI kit). */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" aria-label="×" className="text-xl text-gray-500" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ContactDialog({ contact, onClose }: { contact: Contact | null; onClose: () => void }) {
  const c = useUsedCopy();
  return (
    <Dialog open={!!contact} onClose={onClose} title={c.L("التواصل مع البائع", "Contact the seller")}>
      {contact ? (
        <div className="space-y-3">
          <SellerLine seller={contact.seller} />
          {contact.whatsappUrl ? (
            <a className={`${btn.whatsapp} w-full`} href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">
              {c.L("واتساب", "WhatsApp")}
            </a>
          ) : null}
          {contact.phone ? (
            <a className={`${btn.outline} w-full`} href={`tel:${contact.phone}`} dir="ltr">
              {c.L("اتصال", "Call")} {contact.phone}
            </a>
          ) : null}
          {!contact.phone && !contact.whatsappUrl ? <p className="text-sm text-gray-500">{c.L("لا يوجد رقم متاح لهذا البائع.", "No phone number is available.")}</p> : null}
          {contact.documents?.length ? <UsedFiles files={contact.documents} /> : null}
          <Disclaimer />
        </div>
      ) : null}
    </Dialog>
  );
}

export function RateDialog({ revealId, onClose, onDone }: { revealId: string | null; onClose: () => void; onDone: () => void }) {
  const c = useUsedCopy();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!revealId || !rating) return;
    setBusy(true);
    try {
      const r = await usedApi.review(revealId, rating, comment.trim() || undefined);
      notify.ok(r.counted ? c.L("شكرًا، سُجّل تقييمك", "Thanks, your rating was saved") : c.L("سُجّل تقييمك، ويُحتسب بعد مرور 14 يومًا على إنشاء حسابك.", "Saved; it counts once your account is 14 days old."));
      onDone();
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر إرسال التقييم", "Could not send the rating")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!revealId} onClose={onClose} title={c.L("قيّم البائع", "Rate the seller")}>
      <div className="flex gap-1 text-3xl" role="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={String(n)} className={n <= rating ? "text-amber-500" : "text-gray-300"} onClick={() => setRating(n)}>
            ★
          </button>
        ))}
      </div>
      <textarea className={input} rows={3} maxLength={1000} placeholder={c.L("تعليق (اختياري)", "Comment (optional)")} value={comment} onChange={(e) => setComment(e.target.value)} />
      <button type="button" className={`${btn.primary} w-full`} disabled={!rating || busy} onClick={() => void send()}>
        {c.L("إرسال التقييم", "Send rating")}
      </button>
    </Dialog>
  );
}

export type ReportTarget =
  | { targetType: "LISTING"; listingId: string }
  | { targetType: "SELLER"; sellerUserId: string; listingId?: string }
  | { targetType: "WANTED"; wantedId: string };

export function ReportDialog({ target, onClose }: { target: ReportTarget | null; onClose: () => void }) {
  const c = useUsedCopy();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!target || !reason) return;
    setBusy(true);
    try {
      await usedApi.report({ ...target, reason, note: note.trim() || undefined });
      notify.ok(c.L("وصل البلاغ، وستراجعه الإدارة.", "Report received; Montra will review it."));
      setReason(null);
      setNote("");
      onClose();
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر إرسال البلاغ", "Could not send the report")));
    } finally {
      setBusy(false);
    }
  };
  const title = target?.targetType === "SELLER" ? c.L("إبلاغ عن البائع", "Report this seller") : c.L("إبلاغ عن الإعلان", "Report this listing");
  return (
    <Dialog open={!!target} onClose={onClose} title={title}>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(REPORT_REASONS) as ReportReason[]).filter((r) => r !== "ALREADY_SOLD" || target?.targetType === "LISTING").map((r) => (
          <Chip key={r} active={reason === r} onClick={() => setReason(r)}>
            {c.reason(r)}
          </Chip>
        ))}
      </div>
      <textarea className={input} rows={3} maxLength={1000} placeholder={c.L("تفاصيل (اختياري)", "Details (optional)")} value={note} onChange={(e) => setNote(e.target.value)} />
      <button type="button" className={`${btn.danger} w-full`} disabled={!reason || busy} onClick={() => void send()}>
        {c.L("إرسال البلاغ", "Send report")}
      </button>
    </Dialog>
  );
}

export function WantedCard({ w }: { w: Wanted }) {
  const c = useUsedCopy();
  return (
    <Link href={usedRoutes.wantedOne(w.id)} className={`${card} block space-y-1 hover:bg-gray-50`}>
      <p className="font-semibold">{w.title}</p>
      <div className="flex flex-wrap gap-1">
        {w.category ? <Pill>{c.cat(w.category)}</Pill> : null}
        {w.status !== "OPEN" ? <Pill>{w.status === "EXPIRED" ? c.L("منتهي", "Expired") : c.L("مغلق", "Closed")}</Pill> : null}
        {w.replied ? <Pill tone="bg-emerald-100 text-emerald-800">{c.L("رددت عليه", "You replied")}</Pill> : null}
        {w.isMine && w.repliesCount != null ? <Pill tone="bg-sky-100 text-sky-800">{c.L(`الردود: ${w.repliesCount}`, `Replies: ${w.repliesCount}`)}</Pill> : null}
      </div>
      <p className="text-xs text-gray-500">
        {flag(w.countryCode)} {w.brand ? `${w.brand} · ` : ""}
        {w.maxBudget ? `${c.L("حتى", "Up to")} ${c.money(w.maxBudget, w.currency)} · ` : ""}
        {c.L("ينتهي", "Expires")} {c.date(w.expiresAt)}
      </p>
    </Link>
  );
}

export function Pager({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (p: number) => void }) {
  const c = useUsedCopy();
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3 py-4 text-sm">
      <button type="button" className={btn.outline} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {c.L("السابق", "Previous")}
      </button>
      <span>
        {page} / {pages}
      </span>
      <button type="button" className={btn.outline} disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {c.L("التالي", "Next")}
      </button>
    </div>
  );
}
