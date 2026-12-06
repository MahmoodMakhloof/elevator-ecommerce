"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BadgeCheck, Loader2, Lock, MessageCircle, Phone, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Stars } from "@/components/trust/Stars";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import type { OwnerBid, OwnerTender } from "@/lib/tenders/types";
import { FollowUpBox, TeaserTrust } from "@/lib/tenders/trust";
import { FeePanel, FileList, ServiceChips, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/shared";
import { BidsOpening, SealedBox, TenderMotionStyles, WinnerStamp, openingPending } from "@/components/tenders/TenderMotion";

/** The owner's tender: pay to publish, follow, close, compare the sealed bids after close, award, rate. */
export function TenderDetailClient() {
  const { L, money, name, date, left, serviceLabel } = useTenders();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [t, setT] = useState<OwnerTender | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [creationFee, setCreationFee] = useState<number | null>(null);
  // v7 motion (visual only): the opening ceremony once per tender on this device, the stamp right after awarding.
  const [opening, setOpening] = useState<boolean | null>(null);
  const [justAwarded, setJustAwarded] = useState(false);

  const load = useCallback(async () => {
    try {
      setT(await tendersApi.get(id));
    } catch (err) {
      setError(apiError(err, L("تعذّر تحميل المناقصة", "Could not load the tender")));
    }
  }, [id, L]);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=/tenders/${id}`);
  }, [sessionState, router, id]);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (t?.bids && opening === null) setOpening(t.bids.length > 0 && openingPending(t.id));
  }, [t?.bids, t?.id, opening]);
  // The fee to pay now (the tender row holds it only once a payment was started).
  useEffect(() => {
    if (t?.canPay) tendersApi.fees(t.countryCode).then((f) => setCreationFee(f.creationFee)).catch(() => undefined);
  }, [t?.canPay, t?.countryCode]);

  const act = async (key: string, fn: () => Promise<OwnerTender | unknown>, ok?: string) => {
    setBusy(key);
    try {
      const r = await fn();
      if (r && typeof r === "object" && "status" in (r as object) && "reference" in (r as object)) setT(r as OwnerTender);
      else await load();
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error(apiError(err, L("تعذّر تنفيذ الطلب", "Something went wrong")));
    } finally {
      setBusy(null);
    }
  };

  if (error) return <p className="mx-auto max-w-3xl px-4 py-8 text-destructive">{error}</p>;
  if (!t) return <Loader2 className="mx-auto my-16 size-6 animate-spin text-muted-foreground" />;

  const pendingCreation = t.payments.find((p) => p.purpose === "CREATION" && ["PENDING", "RECEIPT_SUBMITTED", "REJECTED"].includes(p.status)) ?? null;
  const cur = (n: number) => money(n, t.currency, t.currencyDecimals);
  const rateLater = t.rateableAt && new Date(t.rateableAt).getTime() > Date.now();

  const cancel = () => {
    const p = t.cancelPolicy;
    const msg = p?.refundCreation
      ? L("ستُلغى المناقصة وتُرد رسوم الإنشاء إلى محفظتك. متابعة؟", "The tender will be cancelled and the creation fee refunded to your wallet. Continue?")
      : p?.refundEntries === "ALL"
        ? L("انضمت شركات بالفعل: لن تُرد رسوم الإنشاء، وستُرد رسوم دخول الشركات إليها. متابعة؟", "Companies already joined: the creation fee is not refunded, and their entry fees go back to them. Continue?")
        : L("إلغاء المناقصة؟", "Cancel the tender?");
    if (window.confirm(msg)) void act("cancel", () => tendersApi.cancel(t.id), L("أُلغيت المناقصة", "Tender cancelled"));
  };

  const award = (b: OwnerBid) => {
    if (window.confirm(L(`ترسية المناقصة على «${b.bidder?.name ?? ""}»؟ سيُبلَّغ جميع المشاركين، وتظهر بيانات التواصل بينكما.`, `Award the tender to “${b.bidder?.name ?? ""}”? Everyone will be notified and you will see each other's contact details.`))) {
      void act("award", () => tendersApi.award(t.id, b.id), L("تمت الترسية", "Awarded")).then(() => setJustAwarded(true));
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <TenderMotionStyles />
      <div className="space-y-2">
        <Link href="/tenders" className="text-sm text-muted-foreground hover:underline">{L("← مناقصاتي", "← My tenders")}</Link>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <TenderStatusBadge status={t.status} />
        </div>
        <ServiceChips services={t.services} />
        <p className="text-sm text-muted-foreground">
          {t.reference} · {[name(t.region), t.countryCode].filter(Boolean).join("، ")} · {L("آخر موعد", "Deadline")}: {date(t.deadline)}
          {t.status === "OPEN" && ` (${left(t.deadline)})`}
        </p>
        {t.hidden && <p className="text-sm text-destructive">{L("أخفت الإدارة هذه المناقصة: ", "Hidden by moderation: ")}{t.hideReason}</p>}
        {t.status === "CANCELLED" && t.cancelReason && <p className="text-sm text-muted-foreground">{L("سبب الإلغاء: ", "Cancellation reason: ")}{t.cancelReason}</p>}
        {t.canEdit && (
          <Button asChild size="sm" variant="outline">
            <Link href={`/tenders/new?edit=${t.id}`}>{L("تعديل المناقصة", "Edit the tender")}</Link>
          </Button>
        )}
      </div>

      {t.canPay && (
        <FeePanel
          title={L("رسوم إنشاء المناقصة", "Tender creation fee")}
          amount={pendingCreation?.status === "PENDING" ? pendingCreation.amount : creationFee ?? t.creationFee ?? 0}
          currency={t.currency}
          decimals={t.currencyDecimals}
          pending={pendingCreation}
          onPay={async (m) => {
            const r = await tendersApi.pay(t.id, m);
            setT(r.tender);
            if (r.published) toast.success(L("نُشرت مناقصتك", "Your tender is live"));
            return r;
          }}
          onChanged={() => void load()}
        />
      )}
      {!t.canPay && pendingCreation?.status === "RECEIPT_SUBMITTED" && (
        <Card className="p-4 text-sm">{L("إيصال التحويل قيد المراجعة، وستُنشر المناقصة فور تأكيده.", "Your transfer receipt is under review; the tender goes live once confirmed.")}</Card>
      )}

      {(t.status === "OPEN" || t.status === "CLOSED" || t.status === "AWARDED") && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">
            {L(`${t.participantsCount} شركة منضمة · ${t.bidsCount} عرض`, `${t.participantsCount} companies joined · ${t.bidsCount} bids`)}
            {!t.bidsRevealed && (
              <span className="ms-2 inline-flex items-center gap-1 text-muted-foreground">
                <Lock className="size-3" /> {L("العروض مغلقة حتى الموعد النهائي", "Bids are sealed until the deadline")}
              </span>
            )}
          </p>
          {t.canCloseEarly && (
            <Button size="sm" variant="outline" disabled={!!busy}
              onClick={() => window.confirm(L("إغلاق المناقصة الآن وكشف العروض؟ لن تتمكن الشركات من تقديم عروض بعد ذلك، وتُرد رسوم دخول من لم يقدّم عرضًا بعد.", "Close now and reveal the bids? No more bids will be accepted; companies that had not bid get their entry fee back.")) &&
                void act("close", () => tendersApi.close(t.id))}>
              {busy === "close" && <Loader2 className="animate-spin" />}
              {L("إغلاق مبكر وكشف العروض", "Close early and reveal")}
            </Button>
          )}
        </Card>
      )}

      {/* Before the deadline the API hides every bid: one sealed envelope per bid + the live countdown. */}
      {t.status === "OPEN" && !t.bidsRevealed && <SealedBox deadline={t.deadline} bidsCount={t.bidsCount} envelopes={t.sealedBids} time={date} L={L} />}

      {t.bids && opening && (
        <BidsOpening
          tenderId={t.id}
          L={L}
          onDone={() => setOpening(false)}
          bids={t.bids.map((b) => ({ id: b.id, name: b.bidder?.name ?? "—", total: cur(b.totalAmount), days: b.executionDays != null ? L(`${b.executionDays} يوم`, `${b.executionDays} days`) : null }))}
        />
      )}

      {t.bids && !opening && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{L("مقارنة العروض", "Compare bids")}</h2>
          <p className="text-xs text-muted-foreground">{L("مرتّبة من الأقل سعرًا. مونترا لا تختار ولا توصي: القرار لك.", "Cheapest first. Montra neither chooses nor recommends: the decision is yours.")}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b text-start text-muted-foreground">
                  <th className="p-2 text-start">{L("الشركة", "Company")}</th>
                  <th className="p-2 text-start">{L("الإجمالي", "Total")}</th>
                  <th className="p-2 text-start">{L("مدة التنفيذ", "Execution")}</th>
                  <th className="p-2 text-start">{L("الضمان", "Warranty")}</th>
                  <th className="p-2 text-start">{L("شروط الدفع", "Payment terms")}</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {t.bids.map((b, i) => (
                  <tr key={b.id} className={`tm-rise border-b align-top ${b.isWinner ? "bg-electric/5" : ""}`} style={{ animationDelay: `${Math.min(i, 6) * 60}ms` }}>
                    <td className="p-2">
                      <div className="flex items-center gap-1 font-medium">
                        {b.isWinner && <Trophy className="size-4 text-electric" />}
                        {b.bidder?.name ?? "—"}
                        {b.bidder?.verified && <BadgeCheck className="size-4 text-electric" aria-label={L("موثّقة", "Verified")} />}
                        {b.isWinner && <span className="ms-2"><WinnerStamp animate={justAwarded} L={L} /></span>}
                      </div>
                      {b.bidder && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Stars value={b.bidder.rating} /> {b.bidder.rating.toFixed(1)} ({b.bidder.ratingCount})
                          <Badge variant="outline" className="ms-1">{b.bidder.kind === "TRADER" ? L("تاجر", "Trader") : L("شركة", "Company")}</Badge>
                        </div>
                      )}
                    </td>
                    <td className="p-2 font-semibold">
                      {cur(b.totalAmount)}
                      {/* the list comes cheapest first: a fact, not a recommendation */}
                      {i === 0 && t.bids!.length > 1 && (
                        <span className="tm-rise ms-2 inline-flex rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-success" style={{ animationDelay: "400ms" }}>
                          {L("أقل سعر", "Lowest price")}
                        </span>
                      )}
                      {b.breakdown.length > 0 && (
                        <ul className="mt-1 text-xs font-normal text-muted-foreground">
                          {b.breakdown.map((x) => (<li key={x.service}>{serviceLabel(x.service)}: {cur(x.amount)}</li>))}
                        </ul>
                      )}
                    </td>
                    <td className="p-2">{b.executionDays != null ? L(`${b.executionDays} يوم`, `${b.executionDays} days`) : "—"}</td>
                    <td className="p-2">{b.warranty ?? "—"}</td>
                    <td className="p-2">
                      {b.paymentTerms ?? "—"}
                      {b.notes && <p className="mt-1 text-xs text-muted-foreground">{b.notes}</p>}
                      <FileList files={b.files} />
                    </td>
                    <td className="p-2">
                      {t.canAward && (
                        <Button size="sm" variant="electric" disabled={!!busy} onClick={() => award(b)}>{L("ترسية", "Award")}</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {t.winnerContact && (
        <Card className="space-y-2 p-4">
          <h2 className="font-semibold">{L("تواصل مع الشركة الفائزة", "Contact the winner")}</h2>
          <p>{t.winnerContact.name}</p>
          <div className="flex flex-wrap gap-2">
            {t.winnerContact.phone && (
              <Button asChild size="sm" variant="outline"><a href={`tel:${t.winnerContact.phone}`} dir="ltr"><Phone />{t.winnerContact.phone}</a></Button>
            )}
            {t.winnerContact.whatsappUrl && (
              <Button asChild size="sm" variant="outline"><a href={t.winnerContact.whatsappUrl} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp</a></Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{L("التعاقد بينكما مباشرة؛ مونترا ليست طرفًا فيه.", "You deal directly; Montra is not a party.")}</p>
        </Card>
      )}

      {t.canRate && (
        <Card className="space-y-2 p-4">
          <h2 className="font-semibold">{L("قيّم الشركة الفائزة", "Rate the winner")}</h2>
          {rateLater ? (
            <p className="text-sm text-muted-foreground">{L("يمكنك التقييم بعد ", "You can rate after ")}{date(t.rateableAt)}</p>
          ) : (
            <>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n}`} className={`text-2xl ${n <= rating ? "text-warning" : "text-muted-foreground"}`}>★</button>
                ))}
              </div>
              <Textarea rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={L("تعليقك (اختياري)", "Your comment (optional)")} />
              <Button size="sm" variant="electric" disabled={!rating || !!busy} onClick={() => void act("rate", () => tendersApi.review(t.id, rating, comment.trim() || undefined), L("شكرًا لتقييمك", "Thanks for rating"))}>
                {L("إرسال التقييم", "Send rating")}
              </Button>
            </>
          )}
        </Card>
      )}
      {t.review && <p className="text-sm text-muted-foreground">{L("تقييمك: ", "Your rating: ")}{"★".repeat(t.review.rating)}</p>}

      {t.status === "AWARDED" && t.followUp && (
        <FollowUpBox
          mine={t.followUp.mine}
          other={t.followUp.company}
          otherLabel={L("رأي الشركة", "The company says")}
          submit={async (st) => setT(await tendersApi.progress(t.id, st))}
        />
      )}
      {t.companyReview && (
        <p className="text-sm text-muted-foreground">{L("تقييم الشركة لجديتك: ", "The company rated your reliability: ")}{"★".repeat(t.companyReview.rating)}</p>
      )}

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">{L("تفاصيل المناقصة", "Tender details")}</h2>
        {t.description && <p className="whitespace-pre-line text-sm">{t.description}</p>}
        {t.siteVisitNote && <p className="text-sm"><strong>{L("معاينة الموقع: ", "Site visit: ")}</strong>{t.siteVisitNote}</p>}
        <TeaserTrust scale={t.scale} currency={t.currency} />
        <FileList files={t.files} />
        {t.items.length > 0 && (
          <table className="w-full text-sm">
            <tbody>
              {t.items.map((it) => (
                <tr key={it.id} className="border-b">
                  <td className="p-1">{it.name}{it.specs && <span className="block text-xs text-muted-foreground">{it.specs}</span>}</td>
                  <td className="p-1 text-end" dir="ltr">{it.quantity} {it.unit ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {t.canCancel && (
        <Button variant="ghost" className="text-destructive" disabled={!!busy} onClick={cancel}>
          {L("إلغاء المناقصة", "Cancel the tender")}
        </Button>
      )}
    </div>
  );
}
