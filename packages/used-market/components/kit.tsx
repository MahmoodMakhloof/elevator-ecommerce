"use client";

/**
 * USED-MARKET — shared pieces of سوق المستعمل on the web (same file in
 * frontend-client and frontend-trader; the app-specific bits come from
 * lib/used/adapter). Built on each app's design tokens and its own Button and
 * Badge variants (docs/DESIGN_PREMIUM.md): cards are bg-card + shadow-1 with
 * no border, chips 40px / radius 12 with an ink active state, Lucide icons
 * only, Latin digits, dark-mode safe. Mirrors the mobile used kit
 * (mobile/apps/*\/src/features/used/kit.tsx).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Heart,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  Phone,
  RotateCw,
  ShoppingBag,
  Star,
  Tag,
  Tags,
  TriangleAlert,
  X,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { badgeVariants } from "@/components/ui/badge";
import { assetUrl, usedApi, usedError } from "@/lib/used/api";
import { localizeCity, notify, usedRoutes, useUsedLocale } from "@/lib/used/adapter";
import type { Contact, Listing, ListingBuyer, ListingStatus, PriceMode, ReportReason, Seller, UsedCategory, UsedFile, Wanted } from "@/lib/used/types";

// ── copy ────────────────────────────────────────────────────────────────────

/** Badge tone of a pill: maps onto the Badge variants both apps share. */
export type PillTone = "neutral" | "action" | "success" | "warning" | "danger" | "info";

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
const STATUS: Record<ListingStatus, [string, string, PillTone]> = {
  PENDING_REVIEW: ["قيد المراجعة", "In review", "warning"],
  ACTIVE: ["نشط", "Active", "success"],
  RESERVED: ["محجوز", "Reserved", "action"],
  SOLD: ["مباع", "Sold", "neutral"],
  EXPIRED: ["منتهي", "Expired", "neutral"],
  REJECTED: ["مرفوض", "Rejected", "danger"],
};
const SELLER_KIND: Record<string, [string, string]> = {
  TRADER: ["تاجر", "Trader"],
  FACTORY: ["مصنع", "Factory"],
  COMPANY: ["شركة", "Company"],
  TECHNICIAN: ["فني", "Technician"],
  INDIVIDUAL: ["فرد", "Individual"],
};
const WANTED_STATUS: Record<string, [string, string]> = {
  OPEN: ["مفتوح", "Open"],
  EXPIRED: ["منتهي", "Expired"],
  CLOSED: ["مغلق", "Closed"],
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

const NUMBER_LOCALE = { ar: "ar-EG-u-nu-latn", en: "en-US" } as const;

/** Bilingual copy helpers (Arabic default, English). Enums never render raw. */
export function useUsedCopy() {
  const locale = useUsedLocale();
  const ar = locale === "ar";
  const L = (a: string, e: string) => (ar ? a : e);
  const pick = (m: Record<string, readonly [string, string, ...unknown[]]>, k: string | null | undefined) => (k && m[k] ? (ar ? m[k][0] : m[k][1]) : "");
  const moneyParts = (amount: number, currency: string, decimals = 2): { value: string; unit: string } => {
    try {
      const parts = new Intl.NumberFormat(NUMBER_LOCALE[locale], { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: decimals }).formatToParts(amount);
      const value = parts
        .filter((p) => p.type !== "currency" && p.type !== "literal")
        .map((p) => p.value)
        .join("")
        .replace(/[‎‏؜]/g, "");
      // «ج.م.‏» → «ج.م», as everywhere else on the site.
      const unit = (parts.find((p) => p.type === "currency")?.value ?? currency).replace(/[\u200e\u200f\u061c]/g, "").replace(/\.$/, "");
      return { value, unit };
    } catch {
      return { value: String(amount), unit: currency };
    }
  };
  const money = (amount: number, currency: string, decimals = 2) => {
    const m = moneyParts(amount, currency, decimals);
    return `${m.value} ${m.unit}`;
  };
  const date = (iso: string | null | undefined, withTime = false) =>
    iso ? new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(new Date(iso)) : "—";
  const price = (l: { priceMode: PriceMode; price: number | null; currency: string; currencyDecimals: number }) => {
    if (l.price == null) return L("السعر عند الطلب", "Price on request");
    const amount = money(l.price, l.currency, l.currencyDecimals);
    return l.priceMode === "NEGOTIABLE" ? `${amount} · ${pick(PRICE_MODE, "NEGOTIABLE")}` : amount;
  };
  return {
    ar,
    L,
    money,
    moneyParts,
    date,
    price,
    /** Only the amount (render it LTR); null when the price is on request. */
    amount: (l: { price: number | null; currency: string; currencyDecimals: number }) => (l.price == null ? null : money(l.price, l.currency, l.currencyDecimals)),
    cat: (c: { nameAr: string; nameEn: string } | null | undefined) => (c ? (ar ? c.nameAr : c.nameEn || c.nameAr) : ""),
    place: (x: { city?: string | null; region?: { nameAr: string; nameEn: string } | null; country?: { nameAr: string; nameEn: string } | null }) =>
      [localizeCity(x.city, ar ? "ar" : "en"), x.region ? (ar ? x.region.nameAr : x.region.nameEn) : null, x.country ? (ar ? x.country.nameAr : x.country.nameEn) : null].filter(Boolean).join(" · "),
    condition: (k: string | null | undefined) => pick(CONDITION, k),
    priceMode: (k: string) => pick(PRICE_MODE, k),
    status: (k: string) => pick(STATUS, k),
    wantedStatus: (k: string) => pick(WANTED_STATUS, k),
    sellerKind: (k: string) => pick(SELLER_KIND, k),
    reason: (k: string) => pick(REPORT_REASONS, k),
  };
}

export const CONDITIONS = Object.keys(CONDITION);
export const PRICE_MODES = Object.keys(PRICE_MODE) as PriceMode[];

/** Active used-market categories (admin order). */
export function useUsedCategories() {
  const [cats, setCats] = useState<UsedCategory[]>([]);
  useEffect(() => {
    usedApi.categories().then(setCats).catch(() => undefined);
  }, []);
  return cats;
}

// ── tokens: classes from each app's own Button / Badge / Input ──────────────

/** Button looks from the app's shared Button variants (one primary per screen). */
export const btn = {
  /** The screen's one primary action (action blue, 48). */
  primary: buttonVariants({ variant: "electric", size: "lg" }),
  outline: buttonVariants({ variant: "outline" }),
  /** Small secondary action inside a row (40 + 44 hit area). */
  small: buttonVariants({ variant: "outline", size: "sm" }),
  danger: buttonVariants({ variant: "outline" }) + " text-destructive",
  ghost: buttonVariants({ variant: "ghost", size: "sm" }),
  link: "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-action-text underline-offset-4 hover:underline disabled:opacity-50",
};
const field =
  "w-full rounded border-[1.5px] border-input bg-card px-4 text-[15px] text-foreground placeholder:text-text-faint transition-colors focus-visible:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/25 disabled:cursor-not-allowed disabled:opacity-60";
export const input = `${field} h-12`;
export const textarea = `${field} py-3 leading-relaxed`;
/** Layer 1 surface: card + shadow-1, no border, padding 16. */
export const card = "rounded-lg bg-card p-4 text-card-foreground shadow-1";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const BADGE: Record<PillTone, "secondary" | "default" | "success" | "warning" | "destructive" | "info"> = {
  neutral: "secondary",
  action: "default",
  success: "success",
  warning: "warning",
  danger: "destructive",
  info: "info",
};

/** A 6px tag on the app's Badge variants. */
export function Pill({ children, tone = "neutral", className = "" }: { children: React.ReactNode; tone?: PillTone; className?: string }) {
  return <span className={`${badgeVariants({ variant: BADGE[tone] })} ${className}`}>{children}</span>;
}

export function StatusPill({ status }: { status: ListingStatus }) {
  const c = useUsedCopy();
  return <Pill tone={STATUS[status][2]}>{c.status(status)}</Pill>;
}

/** Filter / choice chip: 40 tall (44 hit area), radius 12, ink when active. */
export function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={!!active}
      onClick={onClick}
      className={`hit-44 inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded border-[1.5px] px-4 text-sm font-medium transition-colors ${focus} ${
        active ? "border-ink bg-ink text-ink-foreground" : "border-border-strong bg-card text-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}

/** Five Lucide stars filled up to the rounded rating (amber does not count against the budget). */
export function StarsView({ rating, size = "sm" }: { rating: number; size?: "sm" | "md" }) {
  const full = Math.round(rating);
  const cls = size === "md" ? "size-5" : "size-3.5";
  return (
    <span role="img" aria-label={`${rating.toFixed(1)} / 5`} className="inline-flex items-center gap-0.5 align-middle" dir="ltr">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={`${cls} ${n <= full ? "fill-signal text-signal" : "text-border-strong"}`} strokeWidth={1.75} />
      ))}
    </span>
  );
}

/** Star + "4.8" + "(31)" (rule 6). */
export function RatingText({ rating, count }: { rating: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums" dir="ltr">
      <Star aria-hidden className="size-3.5 fill-signal text-signal" strokeWidth={1.75} />
      {rating.toFixed(1)}
      {count != null ? <span className="text-muted-foreground">({count})</span> : null}
    </span>
  );
}

export function SellerLine({ seller, link = true }: { seller: Seller | null; link?: boolean }) {
  const c = useUsedCopy();
  if (!seller) return null;
  const name = <span className="font-medium">{seller.name}</span>;
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      {link ? (
        <Link href={usedRoutes.seller(seller.userId)} className={`rounded-sm hover:underline ${focus}`}>
          {name}
        </Link>
      ) : (
        name
      )}
      <Pill>{c.sellerKind(seller.kind)}</Pill>
      {seller.verified ? (
        <Pill tone="action">
          <BadgeCheck aria-hidden strokeWidth={1.75} />
          {c.L("موثّق", "Verified")}
        </Pill>
      ) : null}
      {seller.ratingCount ? (
        <span className="text-[13px] text-muted-foreground" aria-label={c.L(`التقييم ${seller.rating.toFixed(1)} من ${seller.ratingCount}`, `Rated ${seller.rating.toFixed(1)} by ${seller.ratingCount}`)}>
          <RatingText rating={seller.rating} count={seller.ratingCount} />
        </span>
      ) : (
        <span className="text-[13px] text-muted-foreground">{c.L("لا تقييمات بعد", "No ratings yet")}</span>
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

/** Price (rule 6): amount 700 LTR tabular, the currency 12 muted, «قابل للتفاوض» beside it. */
export function UsedPrice({ item, big }: { item: { priceMode: PriceMode; price: number | null; currency: string; currencyDecimals: number }; big?: boolean }) {
  const c = useUsedCopy();
  if (item.price == null) return <p className="text-sm text-muted-foreground">{c.L("السعر عند الطلب", "Price on request")}</p>;
  const m = c.moneyParts(item.price, item.currency, item.currencyDecimals);
  return (
    <p className="flex flex-wrap items-baseline gap-2">
      <span dir="ltr" className="inline-flex items-baseline gap-1">
        <span className={`font-bold tabular-nums text-foreground ${big ? "text-[32px] leading-none" : "text-base"}`}>{m.value}</span>
        <span className="text-xs text-muted-foreground">{m.unit}</span>
      </span>
      {item.priceMode === "NEGOTIABLE" ? <span className="text-[13px] text-muted-foreground">{c.priceMode("NEGOTIABLE")}</span> : null}
    </p>
  );
}

/** The seller on one line: the name with the verified mark, and the rating (else what they are). */
export function SellerTrust({ seller }: { seller: Seller | null }) {
  const c = useUsedCopy();
  if (!seller) return null;
  return (
    <span className="flex min-w-0 items-center gap-2 text-[13px]">
      <span className="truncate">{seller.name}</span>
      {seller.verified ? <BadgeCheck role="img" aria-label={c.L("بائع موثّق", "Verified seller")} className="size-4 shrink-0 text-action-text" strokeWidth={2} /> : null}
      {seller.ratingCount ? (
        <span className="shrink-0 text-muted-foreground" aria-label={c.L(`التقييم ${seller.rating.toFixed(1)} من ${seller.ratingCount}`, `Rated ${seller.rating.toFixed(1)} by ${seller.ratingCount}`)}>
          <RatingText rating={seller.rating} count={seller.ratingCount} />
        </span>
      ) : seller.verified ? null : (
        <span className="shrink-0 text-muted-foreground">{c.sellerKind(seller.kind)}</span>
      )}
    </span>
  );
}

/** Square 1:1 photo on surface-sunken, or the category icon when there is none (rule 7). */
export function UsedThumb({ src, alt, className = "size-24" }: { src: string | null | undefined; alt: string; className?: string }) {
  const c = useUsedCopy();
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={assetUrl(src)} alt={alt} className={`${className} shrink-0 rounded-md bg-surface-sunken object-cover`} loading="lazy" />;
  }
  return (
    <span className={`${className} grid shrink-0 place-items-center rounded-md bg-surface-sunken text-text-faint`} role="img" aria-label={c.L("لا توجد صورة", "No photo")}>
      <Box aria-hidden className="size-7" strokeWidth={1.75} />
    </span>
  );
}

/**
 * The one listing card of سوق المستعمل: 96px square photo, title, price (LTR, Latin
 * digits), then condition and place on one line and the seller under them. `sellerView`
 * swaps the seller line for the seller's own numbers (views, contacts, buyers who
 * confirmed).
 */
export function ListingCard({ item, showStatus, sellerView }: { item: Listing; showStatus?: boolean; sellerView?: boolean }) {
  const c = useUsedCopy();
  const about = [item.condition ? c.condition(item.condition) : null, c.place(item)].filter(Boolean).join(" · ");
  return (
    <Link href={usedRoutes.listing(item.id)} className={`${card} press flex gap-3 transition-shadow hover:shadow-2 max-md:p-3 ${focus}`}>
      <UsedThumb src={item.images[0]} alt={item.title} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="line-clamp-2 text-[15px] font-semibold leading-snug">{item.title}</p>
        <UsedPrice item={item} />
        {about ? <span className="truncate text-[13px] text-muted-foreground">{about}</span> : null}
        {showStatus || item.safetyCritical || item.featured ? (
          <div className="flex flex-wrap gap-1">
            {showStatus ? <StatusPill status={item.status} /> : null}
            {item.safetyCritical ? <Pill tone="warning">{c.L("قطعة أمان", "Safety part")}</Pill> : null}
            {item.featured ? <Pill tone="action">{c.L("مميز", "Featured")}</Pill> : null}
          </div>
        ) : null}
        {sellerView ? (
          <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            <span className="tabular-nums">
              {c.L(`مشاهدة ${item.viewsCount ?? 0} · تواصل ${item.revealsCount ?? 0}`, `${item.viewsCount ?? 0} views · ${item.revealsCount ?? 0} contacts`)}
            </span>
            {item.confirmedBuyers ? <Pill tone="success">{c.L(`أكّد ${item.confirmedBuyers} مشترٍ الشراء`, `${item.confirmedBuyers} buyer(s) confirmed buying`)}</Pill> : null}
          </span>
        ) : (
          <SellerTrust seller={item.seller} />
        )}
      </div>
    </Link>
  );
}

/** Loading shape of a listing grid (rule 12). */
export function ListingSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-3 md:grid-cols-2" role="status" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`${card} flex gap-3`}>
          <div className="size-24 shrink-0 animate-pulse rounded-sm bg-surface-sunken motion-reduce:animate-none" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-4 w-3/4 animate-pulse rounded-xs bg-muted motion-reduce:animate-none" />
            <div className="h-4 w-1/3 animate-pulse rounded-xs bg-muted motion-reduce:animate-none" />
            <div className="h-3 w-1/2 animate-pulse rounded-xs bg-muted motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Error state with retry (one sentence, one action). */
export function UsedError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const c = useUsedCopy();
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-danger-soft text-destructive">
        <TriangleAlert className="size-7" strokeWidth={1.75} />
      </span>
      <p className="max-w-sm text-[15px] font-medium">{message}</p>
      {onRetry ? (
        <button type="button" className={btn.outline} onClick={onRetry}>
          {c.L("حاول مرة أخرى", "Try again")}
        </button>
      ) : null}
    </div>
  );
}

/** The owner's fast actions: «تم البيع» on a live listing, «إعادة النشر» on a sold/expired one. */
export function OwnerQuickActions({ item, onChanged }: { item: Listing; onChanged: (l: Listing) => void }) {
  const c = useUsedCopy();
  const [busy, setBusy] = useState(false);
  const [soldOpen, setSoldOpen] = useState(false);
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
      <>
        <button type="button" className={`${btn.outline} w-full`} disabled={busy} onClick={() => setSoldOpen(true)}>
          <Check aria-hidden strokeWidth={1.75} />
          {c.L("تم البيع", "Mark as sold")}
        </button>
        <SoldDialog
          open={soldOpen}
          item={item}
          onClose={() => setSoldOpen(false)}
          onDone={(l) => {
            setSoldOpen(false);
            onChanged(l);
          }}
        />
      </>
    );
  }
  if (item.canRenew) {
    return (
      <button type="button" className={`${btn.outline} w-full`} disabled={busy} onClick={() => void run(() => usedApi.renew(item.id), c.L("أُعيد نشر الإعلان", "Republished"))}>
        <RotateCw aria-hidden strokeWidth={1.75} />
        {c.L("إعادة النشر", "Republish")}
      </button>
    );
  }
  return null;
}

/** Western digits from what was typed (Arabic-Indic digits, separators). */
const toNumber = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,،\s]/g, ""));

/**
 * «تم البيع»: optional sold price and the buyer — one of the people who took my
 * number on this listing (GET /used/me/listings/:id/buyers) or «خارج مونترا».
 * Both optional: a plain «تأكيد» still marks it sold (year-1 deal data).
 */
export function SoldDialog({ open, item, onClose, onDone }: { open: boolean; item: Listing; onClose: () => void; onDone: (l: Listing) => void }) {
  const c = useUsedCopy();
  const [buyers, setBuyers] = useState<ListingBuyer[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [buyer, setBuyer] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setBuyers(null);
    setLoadFailed(false);
    setBuyer(null);
    setPrice("");
    usedApi
      .buyers(item.id)
      .then((r) => live && setBuyers(r.items ?? []))
      .catch(() => {
        if (!live) return;
        setBuyers([]);
        setLoadFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, item.id]);

  const n = toNumber(price);
  const priceBad = price.trim() !== "" && !(Number.isFinite(n) && n > 0);
  const send = async () => {
    if (priceBad) return;
    setBusy(true);
    try {
      const l = await usedApi.setStatus(item.id, "SOLD", {
        ...(price.trim() ? { soldPrice: n } : {}),
        ...(buyer === "outside" ? { soldOutside: true } : buyer ? { buyerRevealId: buyer } : {}),
      });
      notify.ok(c.L("عُلّم الإعلان «مباع»", "Marked as sold"));
      onDone(l);
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر تنفيذ الطلب", "Something went wrong")));
    } finally {
      setBusy(false);
    }
  };

  const choices: Array<{ key: string; label: string; hint?: string }> = [
    ...(buyers ?? []).map((b) => ({ key: b.revealId, label: b.name || c.L("مشترٍ من مونترا", "A Montra buyer"), hint: `${c.L("تواصل معك", "Contacted you")} ${c.date(b.contactedAt)}` })),
    { key: "outside", label: c.L("من خارج مونترا", "Outside Montra") },
  ];
  return (
    <Dialog open={open} onClose={onClose} title={c.L("تم البيع", "Mark as sold")}>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {c.L("أخبرنا لمن بعت وبكم تقريبًا. الإجابة اختيارية ولا تظهر لأحد.", "Tell us who bought it and for about how much. Optional, and never shown to anyone.")}
      </p>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-[13px] font-semibold">{c.L("لمن بعت؟", "Who bought it?")}</legend>
        {buyers === null ? (
          <div className="space-y-2" aria-busy>
            <div className="skeleton h-12 rounded-md" />
            <div className="skeleton h-12 rounded-md" />
          </div>
        ) : (
          <div role="radiogroup" aria-label={c.L("لمن بعت؟", "Who bought it?")} className="space-y-2">
            {loadFailed ? <p className="text-[13px] text-muted-foreground">{c.L("تعذّر تحميل من تواصلوا معك.", "Could not load who contacted you.")}</p> : null}
            {choices.map((x) => {
              const on = buyer === x.key;
              return (
                <button
                  key={x.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setBuyer(on ? null : x.key)}
                  className={`press flex min-h-12 w-full items-center gap-3 rounded-md px-4 py-2 text-start text-[15px] ${focus} ${on ? "border-2 border-action bg-action-soft" : "border border-border bg-card"}`}
                >
                  <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-action" : "border-border-strong"}`}>
                    <span className={`size-2 rounded-full ${on ? "bg-action" : "bg-transparent"}`} />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{x.label}</span>
                    {x.hint ? <span className="text-[13px] text-muted-foreground">{x.hint}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </fieldset>
      <label className="block space-y-2">
        <span className="text-[13px] font-semibold">
          {c.L("بكم بعت؟", "Sold for")} <span className="font-normal text-muted-foreground">{c.L("(اختياري)", "(optional)")}</span>
        </span>
        <span className="flex items-center gap-2">
          <input
            className={input}
            inputMode="decimal"
            dir="ltr"
            maxLength={14}
            value={price}
            aria-invalid={priceBad || undefined}
            onChange={(e) => setPrice(e.target.value)}
          />
          <span className="shrink-0 text-[13px] text-muted-foreground">{item.currency}</span>
        </span>
        {priceBad ? <span className="block text-[13px] text-destructive">{c.L("أدخل مبلغًا صحيحًا.", "Enter a valid amount.")}</span> : null}
      </label>
      <button type="button" className={`${btn.primary} w-full`} disabled={busy || priceBad} onClick={() => void send()}>
        {c.L("تأكيد البيع", "Confirm sale")}
      </button>
    </Dialog>
  );
}

// ── the used-market home: two equal paths ──────────────────────────────────

export type UsedSide = "buy" | "sell";

/** «اشترِ مستعملًا» / «بِع قطعتك»: two equal tabs at the top of the home (selected = action-soft). */
export function UsedSideSwitch({ value, onChange }: { value: UsedSide; onChange: (s: UsedSide) => void }) {
  const c = useUsedCopy();
  const sides = [
    { key: "buy" as const, Icon: ShoppingBag, title: c.L("اشترِ مستعملًا", "Buy used") },
    { key: "sell" as const, Icon: Tag, title: c.L("بِع قطعتك", "Sell your part") },
  ];
  return (
    <div role="tablist" aria-label={c.L("شراء أو بيع", "Buy or sell")} className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 md:max-w-md">
      {sides.map(({ key, Icon, title }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(key)}
            className={`flex h-11 items-center justify-center gap-2 rounded-sm text-[15px] transition-colors ${focus} ${
              active ? "bg-card font-bold text-foreground shadow-1" : "font-medium text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon aria-hidden className={`size-5 ${active ? "text-action-text" : ""}`} strokeWidth={1.75} />
            {title}
          </button>
        );
      })}
    </div>
  );
}

const LINK_ICONS = { heart: Heart, megaphone: Megaphone, chats: MessagesSquare, tags: Tags };

/** The side's own screens in one strip (icon and a short name each), so the listings start on the first screen. */
export function UsedLinks({ links }: { links: Array<{ href: string; icon: keyof typeof LINK_ICONS; title: string; hint?: string; onClick?: (e: React.MouseEvent) => void }> }) {
  return (
    <nav className="grid auto-cols-fr grid-flow-col divide-x divide-divider overflow-hidden rounded-lg bg-card shadow-1">
      {links.map((l) => {
        const Icon = LINK_ICONS[l.icon];
        return (
          <Link
            key={l.href}
            href={l.href}
            onClick={l.onClick}
            title={l.hint}
            className="flex min-h-[52px] min-w-0 items-center justify-center gap-2 px-2 text-[13px] font-medium hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action md:text-sm"
          >
            <Icon aria-hidden className="size-[18px] shrink-0 text-action-text" strokeWidth={1.75} />
            <span className="truncate">{l.title}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** «سوق المستعمل» back link on every used page (to the side the page belongs to). */
export function BackToUsed({ side, label }: { side?: UsedSide; label?: string }) {
  const c = useUsedCopy();
  const Chevron = c.ar ? ChevronRight : ChevronLeft;
  return (
    <Link href={side === "sell" ? `${usedRoutes.home}?side=sell` : usedRoutes.home} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline">
      <Chevron aria-hidden className="size-4" strokeWidth={1.75} />
      {label ?? c.L("سوق المستعمل", "Used market")}
    </Link>
  );
}

/** Page title block: 24/700, optional 13 muted subtitle, one trailing action (PageHeader v2). */
export function UsedHeader({ title, subtitle, action }: { title: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1 className="text-2xl font-bold leading-[1.35]">{title}</h1>
        {subtitle ? <p className="max-w-2xl text-[13px] leading-relaxed text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Empty state that teaches the next step (one action). */
export function UsedEmpty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-action-soft text-action-text">
        <Box className="size-7" strokeWidth={1.75} />
      </span>
      <p className="text-base font-bold">{title}</p>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{body}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

/** `documents`: how many files the seller uploaded. Montra may only say it reviewed what is there. */
export function SafetyNotice({ documents }: { documents: number }) {
  const c = useUsedCopy();
  return (
    <div className="flex gap-3 rounded bg-signal-soft p-4 text-sm text-signal-soft-foreground">
      <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
      <div className="space-y-1">
        <p className="font-bold">{c.L("قطعة أمان مستعملة", "Used safety component")}</p>
        <p className="leading-relaxed">
          {c.L(
            "قطع الأمان تؤثر مباشرة في سلامة الركاب. لا تركّبها إلا بعد فحصها واعتمادها من فني أو جهة فحص مختصة.",
            "Safety components directly affect passenger safety. Install only after a qualified technician or inspection body has checked and approved it.",
          )}{" "}
          {documents
            ? c.L("راجعت مونترا المستندات المرفوعة فقط، ولا تضمن حالة القطعة.", "Montra only reviewed the uploaded documents and does not guarantee the part.")
            : c.L("لم يرفع البائع شهادة فحص، ولا تضمن مونترا حالة القطعة.", "The seller uploaded no inspection certificate, and Montra does not guarantee the part.")}
        </p>
      </div>
    </div>
  );
}

/** The screen's one reassurance line (rule 10). */
export function Disclaimer() {
  const c = useUsedCopy();
  return (
    <p className="text-[13px] leading-relaxed text-muted-foreground">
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
          <button type="button" className={btn.link} onClick={() => void open(f)}>
            <FileText aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
            {f.name}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A centered dialog (layer 3: shadow-3, radius 24; no dependency on either app's dialog). */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const c = useUsedCopy();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="w-full max-w-md space-y-4 rounded-sheet bg-card p-6 text-card-foreground shadow-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" aria-label={c.L("إغلاق", "Close")} className={buttonVariants({ variant: "ghost", size: "icon" })} onClick={onClose}>
            <X aria-hidden className="size-5" strokeWidth={1.75} />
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
            <a className={`${btn.primary} w-full`} href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden strokeWidth={1.75} />
              {c.L("واتساب", "WhatsApp")}
            </a>
          ) : null}
          {contact.phone ? (
            <a className={`${contact.whatsappUrl ? btn.outline : btn.primary} w-full`} href={`tel:${contact.phone}`}>
              <Phone aria-hidden strokeWidth={1.75} />
              {c.L("اتصال", "Call")}
              <span dir="ltr" className="tabular-nums">
                {contact.phone}
              </span>
            </a>
          ) : null}
          {!contact.phone && !contact.whatsappUrl ? <p className="text-sm text-muted-foreground">{c.L("لا يوجد رقم متاح لهذا البائع.", "No phone number is available.")}</p> : null}
          {contact.documents?.length ? <UsedFiles files={contact.documents} /> : null}
          <Disclaimer />
        </div>
      ) : null}
    </Dialog>
  );
}

/** 1–5 star picker: 44px targets, radiogroup semantics. */
export function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const c = useUsedCopy();
  return (
    <div className="flex" role="radiogroup" aria-label={c.L("التقييم", "Rating")} dir="ltr">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={c.L(`${n} من 5`, `${n} of 5`)}
          className={`press grid size-11 place-items-center rounded ${focus}`}
          onClick={() => onChange(n)}
        >
          <Star aria-hidden className={`size-7 ${n <= value ? "fill-signal text-signal" : "text-border-strong"}`} strokeWidth={1.5} />
        </button>
      ))}
    </div>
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
      <StarPicker value={rating} onChange={setRating} />
      <textarea className={textarea} rows={3} maxLength={1000} placeholder={c.L("تعليق (اختياري)", "Comment (optional)")} value={comment} onChange={(e) => setComment(e.target.value)} />
      <button type="button" className={`${btn.primary} w-full`} disabled={!rating || busy} onClick={() => void send()}>
        {c.L("أرسل التقييم", "Send rating")}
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
        {(Object.keys(REPORT_REASONS) as ReportReason[])
          .filter((r) => r !== "ALREADY_SOLD" || target?.targetType === "LISTING")
          .map((r) => (
            <Chip key={r} active={reason === r} onClick={() => setReason(r)}>
              {c.reason(r)}
            </Chip>
          ))}
      </div>
      <textarea className={textarea} rows={3} maxLength={1000} placeholder={c.L("تفاصيل (اختياري)", "Details (optional)")} value={note} onChange={(e) => setNote(e.target.value)} />
      <button type="button" className={`${btn.primary} w-full`} disabled={!reason || busy} onClick={() => void send()}>
        {c.L("أرسل البلاغ", "Send report")}
      </button>
    </Dialog>
  );
}

export function WantedCard({ w }: { w: Wanted }) {
  const c = useUsedCopy();
  return (
    <Link href={usedRoutes.wantedOne(w.id)} className={`${card} press block space-y-2 transition-shadow hover:shadow-2 ${focus}`}>
      <p className="text-[15px] font-medium">{w.title}</p>
      <div className="flex flex-wrap gap-1">
        {w.category ? <Pill>{c.cat(w.category)}</Pill> : null}
        {w.status !== "OPEN" ? <Pill>{c.wantedStatus(w.status)}</Pill> : null}
        {w.replied ? <Pill tone="success">{c.L("رددت عليه", "You replied")}</Pill> : null}
        {w.isMine && w.repliesCount != null ? <Pill tone="action">{c.L(`الردود: ${w.repliesCount}`, `Replies: ${w.repliesCount}`)}</Pill> : null}
      </div>
      <p className="text-[13px] text-muted-foreground">
        {w.brand ? `${w.brand} · ` : ""}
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
      <button type="button" className={btn.small} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {c.L("السابق", "Previous")}
      </button>
      <span dir="ltr" className="tabular-nums text-muted-foreground">
        {page} / {pages}
      </span>
      <button type="button" className={btn.small} disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {c.L("التالي", "Next")}
      </button>
    </div>
  );
}
