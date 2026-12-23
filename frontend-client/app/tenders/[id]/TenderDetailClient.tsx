"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Rating, StarPicker } from "@/components/v2/Rating";
import { ErrorState, OfflineBanner, SignInState } from "@/components/v2/StateView";
import { useFlows } from "@/lib/i18n/flows";
import { supportHref } from "@/lib/support-ref";
import { BidRows, BidSheet, TenderHero, TenderSkeleton, tenderFloor } from "@/components/tenders/flows";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import type { OwnerBid, OwnerTender } from "@/lib/tenders/types";
import { FollowUpBox, TeaserTrust } from "@/lib/tenders/trust";
import { FeePanel, FileList, ServiceChips, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/shared";
import { BidsOpening, SealedBox, TenderMotionStyles, openingPending } from "@/components/tenders/TenderMotion";

/** The owner's tender: pay to publish, follow, close, compare the sealed bids after close, award, rate. */
export function TenderDetailClient() {
  const { L, money, name, date, serviceLabel, n } = useTenders();
  const f = useFlows();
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
  const [openBid, setOpenBid] = useState<OwnerBid | null>(null);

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

  if (sessionState === "anonymous") return <SignInState redirect={`/tenders/${id}`} />;
  if (error && !t) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        <OfflineBanner className="mx-4 mt-4" />
        <ErrorState message={error} onRetry={() => { setError(null); void load(); }} />
      </div>
    );
  }
  if (!t) return <TenderSkeleton />;

  const pendingCreation = t.payments.find((p) => p.purpose === "CREATION" && ["PENDING", "RECEIPT_SUBMITTED", "REJECTED"].includes(p.status)) ?? null;
  const cur = (n: number) => money(n, t.currency, t.currencyDecimals);
  const rateLater = t.rateableAt && new Date(t.rateableAt).getTime() > Date.now();
  const live = t.status === "OPEN" || t.status === "CLOSED" || t.status === "AWARDED";
  const meta = [t.reference, [name(t.region), n.country(t.countryCode)].filter(Boolean).join(L("، ", ", ")), `${f.tender.deadline}: ${date(t.deadline)}`].join(" · ");
  const SECONDARY = "focus-ring press flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-border-strong bg-card px-4 text-[15px] font-semibold disabled:opacity-60";
  const PRIMARY = "focus-ring press flex h-[52px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60";

  const cancel = () => {
    const p = t.cancelPolicy;
    const msg = p?.refundCreation
      ? L("ستُلغى المناقصة وتُرد رسوم الإنشاء إلى محفظتك. متابعة؟", "The tender will be cancelled and the creation fee refunded to your wallet. Continue?")
      : p?.refundEntries === "ALL"
        ? L("انضمت شركات بالفعل: لن تُرد رسوم الإنشاء، وستُرد رسوم دخول الشركات إليها. متابعة؟", "Companies already joined: the creation fee is not refunded, and their entry fees go back to them. Continue?")
        : L("إلغاء المناقصة؟", "Cancel the tender?");
    if (window.confirm(msg)) void act("cancel", () => tendersApi.cancel(t.id), L("أُلغيت المناقصة", "Tender cancelled"));
  };

  // The ONE «ترسية» lives in the bid sheet.
  const award = (b: OwnerBid) => {
    if (window.confirm(L(`ترسية المناقصة على «${b.bidder?.name ?? ""}»؟ سيُبلَّغ جميع المشاركين، وتظهر بيانات التواصل بينكما.`, `Award the tender to “${b.bidder?.name ?? ""}”? Everyone will be notified and you will see each other's contact details.`))) {
      void act("award", () => tendersApi.award(t.id, b.id), L("تمت الترسية", "Awarded")).then(() => {
        setJustAwarded(true);
        setOpenBid(null);
      });
    }
  };

  return (
    <div data-v2 className="min-h-[100dvh] bg-background pb-8 lg:min-h-0">
      <TenderMotionStyles />
      <TenderHero
        title={t.title}
        back={{ href: "/tenders", label: f.tender.myTenders }}
        badge={<TenderStatusBadge status={t.status} />}
        meta={meta}
        floor={tenderFloor(t.status, !!t.review)}
        deadline={t.status === "OPEN" ? t.deadline : null}
        bidsCount={live ? t.bidsCount : null}
        extra={
          live ? (
            <span className="text-on-ink-muted">
              {n.joined(t.participantsCount)}
            </span>
          ) : null
        }
      />

      <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 pt-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8 lg:px-8 lg:pt-8">
        <div className="flex min-w-0 flex-col gap-4">
          <OfflineBanner />
          {t.hidden && (
            <p role="status" className="m-0 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
              {L("أخفت الإدارة هذه المناقصة: ", "Hidden by moderation: ")}
              {t.hideReason}
            </p>
          )}
          {t.status === "CANCELLED" && t.cancelReason && (
            <p className="m-0 rounded-md bg-divider px-4 py-3 text-sm text-muted-foreground">
              {L("سبب الإلغاء: ", "Cancellation reason: ")}
              {t.cancelReason}
            </p>
          )}

          {t.canPay && (
            <FeePanel
              title={L("رسوم إنشاء المناقصة", "Tender creation fee")}
              freeAction={L("انشر المناقصة", "Publish the tender")}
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
            <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">
              {L("إيصال التحويل قيد المراجعة، وستُنشر المناقصة فور تأكيده.", "Your transfer receipt is under review; the tender goes live once confirmed.")}
            </p>
          )}

          {/* Before the deadline the API hides every bid: one sealed envelope per bid + the live countdown. */}
          {t.status === "OPEN" && !t.bidsRevealed && <SealedBox deadline={t.deadline} bidsCount={t.bidsCount} envelopes={t.sealedBids} time={date} L={L} />}

          {t.bids && opening && (
            <BidsOpening
              tenderId={t.id}
              L={L}
              onDone={() => setOpening(false)}
              bids={t.bids.map((b) => ({ id: b.id, name: b.bidder?.name ?? "—", total: cur(b.totalAmount), days: b.executionDays != null ? f.common.days(b.executionDays) : null }))}
            />
          )}

          {t.bids && !opening && (
            <section className="flex flex-col gap-3" aria-labelledby="bids-h">
              <div className="flex flex-col gap-1">
                <h2 id="bids-h" className="m-0 text-base font-bold">{f.tender.bids}</h2>
                <p className="m-0 text-[13px] text-muted-foreground">
                  {L("مرتّبة من الأقل سعرًا. مونترا لا تختار ولا توصي: القرار لك.", "Cheapest first. Montra neither chooses nor recommends: the decision is yours.")}
                </p>
              </div>
              {t.bids.length === 0 ? (
                <p className="m-0 rounded-lg bg-card p-4 text-sm text-muted-foreground shadow-1">{f.tender.noBids}</p>
              ) : (
                <BidRows bids={t.bids} currency={t.currency} decimals={t.currencyDecimals} onOpen={setOpenBid} justAwarded={justAwarded} L={L} />
              )}
            </section>
          )}

          {t.winnerContact && (
            <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
              <div className="flex flex-col gap-1">
                <h2 className="m-0 text-base font-bold">{L("تواصل مع الشركة الفائزة", "Contact the winner")}</h2>
                <p className="m-0 text-[15px]">{t.winnerContact.name}</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {t.winnerContact.phone && (
                  <a href={`tel:${t.winnerContact.phone}`} className={SECONDARY}>
                    <Phone aria-hidden className="size-5" strokeWidth={1.75} />
                    <bdi dir="ltr" className="tabular">{t.winnerContact.phone}</bdi>
                  </a>
                )}
                {t.winnerContact.whatsappUrl && (
                  <a href={t.winnerContact.whatsappUrl} target="_blank" rel="noopener noreferrer" className={SECONDARY}>
                    <MessageCircle aria-hidden className="size-5" strokeWidth={1.75} />
                    {L("واتساب", "WhatsApp")}
                  </a>
                )}
              </div>
              <p className="m-0 text-[13px] text-muted-foreground">{L("التعاقد بينكما مباشرة؛ مونترا ليست طرفًا فيه.", "You deal directly; Montra is not a party.")}</p>
            </section>
          )}

          {t.canRate && (
            <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
              <h2 className="m-0 text-base font-bold">{f.tender.rate}</h2>
              {rateLater ? (
                <p className="m-0 text-sm text-muted-foreground">
                  {L("يمكنك التقييم بعد ", "You can rate after ")}
                  {date(t.rateableAt)}
                </p>
              ) : (
                <>
                  <StarPicker value={rating} onChange={setRating} label={f.tender.rate} starLabel={(n) => `${n}/5`} disabled={!!busy} />
                  <Textarea rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={L("تعليقك (اختياري)", "Your comment (optional)")} />
                  <button
                    type="button"
                    className={PRIMARY}
                    disabled={!rating || !!busy}
                    onClick={() => void act("rate", () => tendersApi.review(t.id, rating, comment.trim() || undefined), L("شكرًا لتقييمك", "Thanks for rating"))}
                  >
                    {busy === "rate" && <Loader2 aria-hidden className="size-5 animate-spin" />}
                    {L("أرسل التقييم", "Send rating")}
                  </button>
                </>
              )}
            </section>
          )}
          {t.review && (
            <p className="m-0 flex items-center gap-2 text-sm text-muted-foreground">
              {L("تقييمك:", "Your rating:")} <Rating value={t.review.rating} />
            </p>
          )}

          {t.status === "AWARDED" && t.followUp && (
            <FollowUpBox
              mine={t.followUp.mine}
              other={t.followUp.company}
              otherLabel={L("رأي الشركة", "The company says")}
              submit={async (st) => setT(await tendersApi.progress(t.id, st))}
            />
          )}
          {t.companyReview && (
            <p className="m-0 flex items-center gap-2 text-sm text-muted-foreground">
              {L("تقييم الشركة لجديتك:", "The company rated your reliability:")} <Rating value={t.companyReview.rating} />
            </p>
          )}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--header-h,64px)+24px)]">
          <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
            <h2 className="m-0 text-base font-bold">{L("تفاصيل المناقصة", "Tender details")}</h2>
            <ServiceChips services={t.services} />
            {t.description && <p className="m-0 whitespace-pre-line text-sm leading-relaxed">{t.description}</p>}
            {t.siteVisitNote && (
              <p className="m-0 text-sm">
                <span className="font-medium">{L("معاينة الموقع: ", "Site visit: ")}</span>
                {t.siteVisitNote}
              </p>
            )}
            <TeaserTrust scale={t.scale} currency={t.currency} />
            <FileList files={t.files} />
            {t.items.length > 0 && (
              <ul className="m-0 flex list-none flex-col divide-y divide-divider border-t border-divider p-0">
                {t.items.map((it) => (
                  <li key={it.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0">
                      {it.name}
                      {it.specs && <span className="block text-[13px] text-muted-foreground">{it.specs}</span>}
                    </span>
                    <bdi dir="ltr" className="shrink-0 tabular">{it.quantity} {it.unit ?? ""}</bdi>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {(t.canEdit || t.canCloseEarly || t.canCancel) && (
            <div className="flex flex-col gap-2">
              {t.canEdit && (
                <Link href={`/tenders/new?edit=${t.id}`} className={SECONDARY}>
                  {L("تعديل المناقصة", "Edit the tender")}
                </Link>
              )}
              {t.canCloseEarly && (
                <button
                  type="button"
                  className={SECONDARY}
                  disabled={!!busy}
                  onClick={() =>
                    window.confirm(L("إغلاق المناقصة الآن وكشف العروض؟ لن تتمكن الشركات من تقديم عروض بعد ذلك، وتُرد رسوم دخول من لم يقدّم عرضًا بعد.", "Close now and reveal the bids? No more bids will be accepted; companies that had not bid get their entry fee back.")) &&
                    void act("close", () => tendersApi.close(t.id))
                  }
                >
                  {busy === "close" && <Loader2 aria-hidden className="size-5 animate-spin" />}
                  {L("إغلاق مبكر وكشف العروض", "Close early and reveal")}
                </button>
              )}
              {t.canCancel && (
                <button type="button" disabled={!!busy} onClick={cancel} className="focus-ring flex min-h-11 items-center justify-center rounded-md text-sm font-semibold text-destructive disabled:opacity-50">
                  {L("إلغاء المناقصة", "Cancel the tender")}
                </button>
              )}
            </div>
          )}
          <Link
            href={supportHref("TENDER", t.id, t.reference)}
            className="focus-ring flex min-h-11 items-center justify-center rounded-md text-[13px] font-semibold text-action-text"
          >
            {L("تحتاج مساعدة في هذه المناقصة؟ تواصل مع الدعم", "Need help with this tender? Contact support")}
          </Link>
        </aside>
      </div>

      <BidSheet
        bid={openBid}
        onClose={() => setOpenBid(null)}
        currency={t.currency}
        decimals={t.currencyDecimals}
        serviceLabel={serviceLabel}
        canAward={t.canAward}
        busy={busy === "award"}
        onAward={award}
        L={L}
      />
    </div>
  );
}
