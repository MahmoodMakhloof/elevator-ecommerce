"use client";

/** OWNER: agent "PROVIDERS". Small shared pieces of the services pages: stars, provider card, contact dialog, rating, report. */

import { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Loader2, MessageCircle, Phone, Star } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Contact, type MyReview, type ProviderCard, type ReportReason } from "../_lib/api";
import { CATEGORY_GROUPS, servicesApi as sApi, type ServiceCategory } from "../_lib/api";
import { GROUP_LABEL, KIND_LABEL, REASON_LABEL } from "../_lib/labels";
import { TrustBadges } from "./trust";

export function Stars({ value, size = 4 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center" aria-label={`${value.toFixed(1)} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`size-${size} ${i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} />
      ))}
    </span>
  );
}

export function ProviderCardView({ p }: { p: ProviderCard }) {
  const { L, name } = useMarket();
  return (
    <Link href={`/technicians/${p.id}`} className="block">
      <Card className="flex gap-4 p-4 transition-colors hover:bg-muted/40">
        {p.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.logo} alt="" className="size-16 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-muted text-lg font-bold">{p.displayName.slice(0, 1)}</span>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold">{p.displayName}</p>
            {p.featured && <Badge variant="electric">{L("مميّز", "Featured")}</Badge>}
          </div>
          <p className="flex items-center gap-1 text-xs text-success">
            <BadgeCheck className="size-4" />
            {L(...KIND_LABEL[p.kind])}
          </p>
          <p className="truncate text-xs text-muted-foreground">{p.categories.map((c) => name(c)).join(" · ")}</p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            {p.ratingCount > 0 ? (
              <>
                <Stars value={p.rating} size={3} />
                <span>
                  {p.rating.toFixed(1)} ({p.ratingCount})
                </span>
              </>
            ) : (
              <span>{L("بدون تقييمات بعد", "No reviews yet")}</span>
            )}
            {p.responseRate != null && <span>· {L(`معدل الرد ${p.responseRate}%`, `${p.responseRate}% response rate`)}</span>}
          </p>
          <TrustBadges trust={p.trust} />
        </div>
      </Card>
    </Link>
  );
}

export function ContactDialog({ contact, name, onClose }: { contact: Contact | null; name: string; onClose: () => void }) {
  const { L } = useMarket();
  return (
    <Dialog open={!!contact} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{L(`التواصل مع ${name}`, `Contact ${name}`)}</DialogTitle>
        </DialogHeader>
        {contact && (
          <div className="space-y-3">
            {contact.whatsappUrl && (
              <Button asChild variant="success" className="w-full">
                <a href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle />
                  {L("واتساب", "WhatsApp")}
                </a>
              </Button>
            )}
            {contact.phone && (
              <Button asChild variant="outline" className="w-full">
                <a href={`tel:${contact.phone}`} dir="ltr">
                  <Phone />
                  {contact.phone}
                </a>
              </Button>
            )}
            {!contact.phone && !contact.whatsappUrl && <p className="text-sm text-muted-foreground">{L("لا يوجد رقم متاح.", "No number available.")}</p>}
            {(contact.note || contact.availability) && (
              <div className="space-y-1 rounded-md bg-muted p-3 text-sm">
                {contact.availability && <p>{contact.availability}</p>}
                {contact.note && <p className="whitespace-pre-line">{contact.note}</p>}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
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
      <div className="space-y-1 rounded-md bg-muted p-3 text-sm">
        <p className="font-semibold">{L("تقييمك", "Your rating")}</p>
        <Stars value={myReview.rating} />
        {myReview.comment && <p>{myReview.comment}</p>}
      </div>
    );
  }
  if (rateableAt && new Date(rateableAt).getTime() > Date.now()) {
    const hours = Math.max(1, Math.round((new Date(rateableAt).getTime() - Date.now()) / 3_600_000));
    return <p className="text-xs text-muted-foreground">{L(`يمكنك التقييم بعد نحو ${hours} ساعة.`, `You can rate in about ${hours} h.`)}</p>;
  }
  const send = async () => {
    if (!rating) return toast.error(L("اختر عدد النجوم", "Choose the number of stars"));
    setBusy(true);
    try {
      const r = await submit({ rating, comment: comment.trim() || undefined });
      toast.success(r.counted ? L("شكرًا، تم حفظ تقييمك.", "Thank you, your rating was saved.") : L("شكرًا. سيُحتسب تقييمك بعد مرور فترة على إنشاء حسابك.", "Thank you. Your rating will count once your account is older."));
      onDone({ rating, comment: comment.trim() || null, excludedReason: null });
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ التقييم", "Could not save the rating")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2 rounded-md border p-3">
      <p className="text-sm font-semibold">{L("قيّم مقدّم الخدمة", "Rate the provider")}</p>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" onClick={() => setRating(i)} aria-label={`${i}`}>
            <Star className={`size-7 ${i <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} />
          </button>
        ))}
      </div>
      <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder={L("تعليق (اختياري)", "Comment (optional)")} />
      <Button size="sm" onClick={send} disabled={busy}>
        {busy && <Loader2 className="animate-spin" />}
        {L("إرسال التقييم", "Send rating")}
      </Button>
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
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{L("إبلاغ", "Report")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(REASON_LABEL) as ReportReason[]).map((r) => (
            <Button key={r} size="sm" variant={reason === r ? "default" : "outline"} onClick={() => setReason(r)}>
              {L(...REASON_LABEL[r])}
            </Button>
          ))}
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder={L("ملاحظة (اختياري)", "Note (optional)")} />
        <DialogFooter>
          <Button onClick={send} disabled={!reason || busy}>
            {busy && <Loader2 className="animate-spin" />}
            {L("إرسال البلاغ", "Send report")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
    <div className="space-y-3">
      {CATEGORY_GROUPS.map((g) => {
        const items = list.filter((c) => c.group === g);
        if (!items.length) return null;
        return (
          <div key={g} className="space-y-1">
            <p className="text-xs text-muted-foreground">{L(...GROUP_LABEL[g])}</p>
            <div className="flex flex-wrap gap-2">
              {items.map((c) => (
                <Button key={c.id} type="button" size="sm" aria-pressed={selected.includes(c.id)} variant={selected.includes(c.id) ? "default" : "outline"} onClick={() => onToggle(c.id)}>
                  {name(c)}
                </Button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
