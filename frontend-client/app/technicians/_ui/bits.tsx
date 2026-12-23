"use client";

/** OWNER: agent "PROVIDERS". Small shared pieces of the services pages: stars, provider card, contact dialog, rating, report. */

import { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, ChevronLeft, ChevronRight, Loader2, MessageCircle, Phone, Star } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Avatar } from "@/components/v2/Avatar";
import { Rating, StarPicker } from "@/components/v2/Rating";
import { Sheet } from "@/components/v2/Sheet";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { arHoursOf } from "@/lib/i18n/plural";
import { cn } from "@/lib/utils";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Contact, type MyReview, type ProviderCard, type ReportReason } from "../_lib/api";
import { CATEGORY_GROUPS, servicesApi as sApi, type ServiceCategory } from "../_lib/api";
import { GROUP_LABEL, KIND_LABEL, REASON_LABEL } from "../_lib/labels";

const PRIMARY = "focus-ring press flex h-12 w-full items-center justify-center gap-2 rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60";
const SECONDARY = "focus-ring press flex h-12 w-full items-center justify-center gap-2 rounded-md border-[1.5px] border-border-strong bg-card px-5 text-[15px] font-semibold disabled:opacity-60";
const chip = (on: boolean) =>
  cn("focus-ring press flex h-11 items-center rounded-md px-4 text-sm font-semibold", on ? "bg-ink text-white" : "bg-card text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--border-strong))]");

/** Read-only stars (Lucide, amber fill; does not count against the amber budget). */
export function Stars({ value, size = 4 }: { value: number; size?: number }) {
  const px = size <= 3 ? "size-3" : size >= 7 ? "size-7" : size >= 5 ? "size-5" : "size-4";
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value.toFixed(1)} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={cn(px, i <= Math.round(value) ? "fill-signal text-signal" : "fill-border text-border")} strokeWidth={1.5} />
      ))}
    </span>
  );
}

/** Directory card (ق٧): avatar circle, name, one trust signal, rating, one CTA. */
export function ProviderCardView({ p }: { p: ProviderCard }) {
  const { L, ar, name } = useMarket();
  const Chevron = ar ? ChevronLeft : ChevronRight;
  return (
    <Link href={`/technicians/${p.id}`} className="focus-ring group flex items-center gap-4 rounded-lg bg-card p-4 shadow-1 transition-shadow duration-200 hover:shadow-2">
      <Avatar name={p.displayName} src={p.logo} shape="round" size="lg" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[15px] font-medium">{p.displayName}</span>
          {p.featured && <StatusBadge tone="verified">{L("مميّز", "Featured")}</StatusBadge>}
        </span>
        <span className="flex items-center gap-1 text-[13px] font-medium text-action-text">
          <BadgeCheck aria-hidden className="size-4" strokeWidth={1.75} />
          {L(...KIND_LABEL[p.kind])}
        </span>
        <span className="truncate text-[13px] text-muted-foreground">{p.categories.map((c) => name(c)).join(" · ")}</span>
        <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
          {p.ratingCount > 0 ? <Rating value={p.rating} count={p.ratingCount} /> : <span>{L("بدون تقييمات بعد", "No reviews yet")}</span>}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-action-text">
        <span className="hidden sm:inline">{L("عرض الملف", "View profile")}</span>
        <Chevron aria-hidden className="size-5" strokeWidth={1.75} />
      </span>
    </Link>
  );
}

export function ContactDialog({ contact, name, onClose }: { contact: Contact | null; name: string; onClose: () => void }) {
  const { L } = useMarket();
  return (
    <Sheet open={!!contact} onOpenChange={(o) => !o && onClose()} title={L(`التواصل مع ${name}`, `Contact ${name}`)} closeLabel={L("إغلاق", "Close")}>
      {contact && (
        <div className="flex flex-col gap-3">
          {contact.whatsappUrl && (
            <a href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer" className={PRIMARY}>
              <MessageCircle aria-hidden className="size-5" strokeWidth={1.75} />
              {L("واتساب", "WhatsApp")}
            </a>
          )}
          {contact.phone && (
            <a href={`tel:${contact.phone}`} className={SECONDARY}>
              <Phone aria-hidden className="size-5" strokeWidth={1.75} />
              <bdi dir="ltr" className="tabular">{contact.phone}</bdi>
            </a>
          )}
          {!contact.phone && !contact.whatsappUrl && <p className="m-0 text-sm text-muted-foreground">{L("لا يوجد رقم متاح.", "No number available.")}</p>}
          {(contact.note || contact.availability) && (
            <div className="flex flex-col gap-1 border-t border-divider pt-3 text-sm">
              {contact.availability && <p className="m-0">{contact.availability}</p>}
              {contact.note && <p className="m-0 whitespace-pre-line text-muted-foreground">{contact.note}</p>}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Rating after a contact: opens 24 h after it (the server says when). */
export function RateBox({
  rateableAt,
  myReview,
  submit,
  onDone,
}: {
  rateableAt: string | null;
  myReview: MyReview | null;
  submit: (body: { rating: number; comment?: string }) => Promise<{ counted: boolean }>;
  onDone: (r: MyReview) => void;
}) {
  const { L } = useMarket();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  if (myReview) {
    return (
      <div className="flex flex-col gap-1 text-sm">
        <p className="m-0 flex items-center gap-2 font-medium">
          {L("تقييمك", "Your rating")} <Rating value={myReview.rating} />
        </p>
        {myReview.comment && <p className="m-0 text-muted-foreground">{myReview.comment}</p>}
      </div>
    );
  }
  if (rateableAt && new Date(rateableAt).getTime() > Date.now()) {
    const hours = Math.max(1, Math.round((new Date(rateableAt).getTime() - Date.now()) / 3_600_000));
    return <p className="m-0 text-[13px] text-muted-foreground">{L(`يمكنك التقييم بعد نحو ${arHoursOf(hours)}.`, `You can rate in about ${hours} h.`)}</p>;
  }
  const send = async () => {
    if (!rating) return toast.error(L("اختر عدد النجوم", "Choose the number of stars"));
    setBusy(true);
    try {
      const r = await submit({ rating, comment: comment.trim() || undefined });
      toast.success(r.counted ? L("شكرًا، حُفظ تقييمك.", "Thank you, your rating was saved.") : L("شكرًا. سيُحتسب تقييمك بعد مرور فترة على إنشاء حسابك.", "Thank you. Your rating will count once your account is older."));
      onDone({ rating, comment: comment.trim() || null, excludedReason: null });
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ التقييم", "Could not save the rating")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[15px] font-medium">{L("قيّم مقدّم الخدمة", "Rate the provider")}</p>
      <StarPicker value={rating} onChange={setRating} label={L("التقييم", "Rating")} starLabel={(n) => `${n}/5`} disabled={busy} />
      <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder={L("تعليق (اختياري)", "Comment (optional)")} />
      <button type="button" onClick={() => void send()} disabled={busy || !rating} className={PRIMARY}>
        {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
        {L("أرسل التقييم", "Send rating")}
      </button>
    </div>
  );
}

export function ReportDialog({
  target,
  onClose,
}: {
  target: { targetType: "OFFER"; offerId: string } | { targetType: "PROVIDER"; providerId: string } | { targetType: "JOB"; jobId: string } | null;
  onClose: () => void;
}) {
  const { L } = useMarket();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!target || !reason) return;
    setBusy(true);
    try {
      await servicesApi.report({ ...target, reason, note: note.trim() || undefined });
      toast.success(L("وصل بلاغك. سيراجعه فريق مونترا.", "Report received. The Montra team will review it."));
      onClose();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إرسال البلاغ", "Could not send the report")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={!!target}
      onOpenChange={(o) => !o && onClose()}
      title={L("إبلاغ", "Report")}
      closeLabel={L("إغلاق", "Close")}
      footer={
        <button type="button" onClick={() => void send()} disabled={!reason || busy} className={PRIMARY}>
          {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
          {L("أرسل البلاغ", "Send report")}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <div role="radiogroup" aria-label={L("السبب", "Reason")} className="flex flex-wrap gap-2">
          {(Object.keys(REASON_LABEL) as ReportReason[]).map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)} className={chip(reason === r)}>
              {L(...REASON_LABEL[r])}
            </button>
          ))}
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder={L("ملاحظة (اختياري)", "Note (optional)")} />
      </div>
    </Sheet>
  );
}

/** Active categories for a country (GET /service-categories). */
export function useCategories(countryCode: string | null | undefined) {
  const [list, setList] = useState<ServiceCategory[]>([]);
  useEffect(() => {
    let off = false;
    sApi
      .categories(countryCode || undefined)
      .then((r) => !off && setList(r))
      .catch(() => !off && setList([]));
    return () => {
      off = true;
    };
  }, [countryCode]);
  return list;
}

/** Category options grouped (elevator work, site works…), for a <select>. */
export function CategoryOptions({ list }: { list: ServiceCategory[] }) {
  const { L, name } = useMarket();
  return (
    <>
      {CATEGORY_GROUPS.map((g) => {
        const items = list.filter((c) => c.group === g);
        if (!items.length) return null;
        return (
          <optgroup key={g} label={L(...GROUP_LABEL[g])}>
            {items.map((c) => (
              <option key={c.id} value={c.id}>{name(c)}</option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}

/** Grouped toggle buttons (several for a provider profile, one for a job). */
export function CategoryButtons({ list, selected, onToggle }: { list: ServiceCategory[]; selected: string[]; onToggle: (id: string) => void }) {
  const { L, name } = useMarket();
  return (
    <div className="flex flex-col gap-4">
      {CATEGORY_GROUPS.map((g) => {
        const items = list.filter((c) => c.group === g);
        if (!items.length) return null;
        return (
          <div key={g} className="flex flex-col gap-2">
            <p className="m-0 text-[13px] text-muted-foreground">{L(...GROUP_LABEL[g])}</p>
            <div className="flex flex-wrap gap-2">
              {items.map((c) => (
                <button key={c.id} type="button" aria-pressed={selected.includes(c.id)} onClick={() => onToggle(c.id)} className={chip(selected.includes(c.id))}>
                  {name(c)}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
