"use client";

/**
 * OWNER: agent "PROVIDERS". Public provider profile (GET /providers/:id).
 * «تواصل» (signed in) reveals phone/WhatsApp and records the contact; the
 * rating box opens 24 h after it. Phones are never in the page before that.
 */

import { TrustCard } from "@/components/trust/TrustCard";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BadgeCheck, Flag, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/v2/Avatar";
import { Img } from "@/components/v2/Img";
import { Rating } from "@/components/v2/Rating";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner } from "@/components/v2/StateView";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Contact, type ProviderProfile } from "../_lib/api";
import { KIND_LABEL } from "../_lib/labels";
import { ContactDialog, RateBox, ReportDialog } from "../_ui/bits";
import { DealBox, TrustBadges } from "../_ui/trust";
import { WorkGallery } from "../_ui/works";
import { contractsApi } from "../_lib/contracts";
import { pluralAr } from "@/lib/i18n/plural";

/** `initial`: the public profile read on the server (SEO); refreshed here for the signed-in view. */
export function ProviderProfileClient({ initial = null }: { initial?: ProviderProfile | null } = {}) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { L, ar, name } = useMarket();
  const { user, sessionState } = useAuthStore();
  const [p, setP] = useState<ProviderProfile | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);

  const load = useCallback(() => {
    servicesApi
      .provider(id)
      .then(setP)
      .catch((err) => setError(apiError(err, L("تعذّر تحميل الملف", "Could not load the profile"))));
  }, [id, L]);
  useEffect(() => {
    if (sessionState !== "unknown") load();
  }, [load, sessionState, user?.id]);

  const login = () => router.push(`/login?redirect=${encodeURIComponent(`/technicians/${id}`)}`);
  const onContact = async () => {
    if (!user) return login();
    setBusy(true);
    try {
      const c = await servicesApi.contactProvider(id);
      setContact(c);
      setP((prev) => (prev ? { ...prev, me: { isOwner: false, myReview: null, ...prev.me, contactedAt: new Date().toISOString(), revealId: c.revealId, rateableAt: c.rateableAt } } : prev));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر جلب بيانات التواصل", "Could not load the contact details")));
    } finally {
      setBusy(false);
    }
  };

  if (error && !p) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        <OfflineBanner className="mx-4 mt-4" />
        <ErrorState message={error} onRetry={() => { setError(null); load(); }} />
      </div>
    );
  }
  if (!p) return <ProfileSkeleton />;

  const CARD = "flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1";
  const H2 = "m-0 text-base font-bold";
  const meta = [
    p.responseRate != null ? L(`معدل الرد ${p.responseRate}%`, `${p.responseRate}% response rate`) : null,
    p.yearsExperience ? L(`خبرة ${pluralAr(p.yearsExperience, { one: "سنة", two: "سنتين", few: "سنوات", many: "سنة", other: "سنة" })}`, `${p.yearsExperience} ${p.yearsExperience === 1 ? "year" : "years"}`) : null,
  ].filter(Boolean);

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pb-8 pt-6 lg:pt-10">
      <OfflineBanner />
      {/* Hero: who they are, one trust signal, the rating. */}
      <header className="flex items-center gap-4 rounded-xl bg-card p-4 shadow-2 sm:p-6">
        <Avatar name={p.displayName} src={p.logo} shape="round" size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{p.displayName}</h1>
          <p className="m-0 flex items-center gap-1 text-[13px] font-medium text-action-text">
            <BadgeCheck aria-hidden className="size-4" strokeWidth={1.75} />
            {L(...KIND_LABEL[p.kind])} · {L("موثّق من مونترا", "Verified by Montra")}
          </p>
          <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            {p.ratingCount > 0 ? <Rating value={p.rating} count={p.ratingCount} /> : L("بدون تقييمات بعد", "No reviews yet")}
            {meta.length > 0 && <span>· {meta.join(" · ")}</span>}
          </p>
        </div>
      </header>

      {!p.acceptingJobs && (
        <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">
          {L("لا يستقبل طلبات جديدة حاليًا", "Not taking new jobs right now")}
        </p>
      )}

      {p.me?.isOwner ? (
        <p className="m-0 text-sm text-muted-foreground">
          {L("هذا ملفك.", "This is your profile.")}{" "}
          <Link className="font-semibold text-action-text underline-offset-4 hover:underline" href="/provider">
            {L("لوحة مقدّم الخدمة", "Provider dashboard")}
          </Link>
        </p>
      ) : (
        <section className={cn(CARD, "max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:-mx-4 max-lg:rounded-none max-lg:shadow-2")}>
          <button type="button" onClick={() => void onContact()} disabled={busy} className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60">
            {busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <MessageCircle aria-hidden className="size-5" strokeWidth={1.75} />}
            {L("تواصل مع الفني", "Contact the technician")}
          </button>
          <p className="m-0 text-center text-xs text-muted-foreground">
            {L("لا تُعرض الأرقام للعامة. يُسجَّل التواصل ويمكنك التقييم بعده.", "Numbers are never public. The contact is recorded and you can rate afterwards.")}
          </p>
          <Link href="/technicians/request" className="focus-ring flex min-h-11 items-center justify-center rounded-md text-sm font-semibold text-action-text">
            {L("أو اطلب عروضًا من عدة فنيين", "Or get offers from several technicians")}
          </Link>
        </section>
      )}

      {!p.me?.isOwner && (p.me?.revealId || p.me?.deal?.revealId) && (
        <section className={CARD}>
          {p.me?.revealId && (
            <RateBox
              rateableAt={p.me.rateableAt}
              myReview={p.me.myReview}
              submit={(b) => servicesApi.rateProvider(p.id, b)}
              onDone={(r) => setP((prev) => (prev && prev.me ? { ...prev, me: { ...prev.me, myReview: r } } : prev))}
            />
          )}
          {p.me?.deal?.revealId && (
            <DealBox
              deal={p.me.deal}
              submit={(b) => contractsApi.answerRevealDeal(p.me!.deal!.revealId!, b)}
              onDone={(d) => setP((prev) => (prev && prev.me ? { ...prev, me: { ...prev.me, deal: { ...d, revealId: prev.me.deal?.revealId } } } : prev))}
            />
          )}
        </section>
      )}

      <section className={CARD}>
        <TrustBadges trust={p.trust} full />
        {p.bio && <p className="m-0 whitespace-pre-line border-t border-divider pt-3 text-[15px] leading-relaxed">{p.bio}</p>}
      </section>
      <TrustCard target={{ by: "provider", id: p.id }} />

      <section className={CARD}>
        <h2 className={H2}>{L("الخدمات", "Services")}</h2>
        <div className="flex flex-wrap gap-2">
          {p.categories.map((c) => (
            <StatusBadge key={c.id} tone="verified">{name(c)}</StatusBadge>
          ))}
        </div>
        {p.otherServices && <p className="m-0 text-[13px] text-muted-foreground">{L(`خدمات أخرى: ${p.otherServices}`, `Other services: ${p.otherServices}`)}</p>}
        <dl className="m-0 flex flex-col divide-y divide-divider border-t border-divider text-sm">
          <div className="flex items-baseline justify-between gap-4 py-2">
            <dt className="shrink-0 text-muted-foreground">{L("مناطق العمل", "Coverage")}</dt>
            <dd className="m-0 text-end">{p.coversWholeCountry ? L(`كل مناطق ${name(p.country)}`, `All of ${name(p.country)}`) : p.regions.map((r) => name(r)).join(" · ")}</dd>
          </div>
          {p.brands.length > 0 && (
            <div className="flex items-baseline justify-between gap-4 py-2">
              <dt className="shrink-0 text-muted-foreground">{L("الماركات", "Brands")}</dt>
              <dd className="m-0 text-end">{p.brands.join(" · ")}</dd>
            </div>
          )}
        </dl>
      </section>

      {p.works && p.works.length > 0 && (
        <section className={CARD}>
          <h2 className={H2}>{L("أعمال سابقة", "Past work")}</h2>
          <WorkGallery groups={p.works} />
        </section>
      )}

      {p.portfolio.length > 0 && (
        <section className={CARD}>
          <h2 className={H2}>{p.works?.length ? L("صور أخرى", "More photos") : L("أعمال سابقة", "Past work")}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {p.portfolio.map((u) => (
              <Img key={u} src={u} frameClassName="aspect-square rounded-sm" />
            ))}
          </div>
        </section>
      )}

      <section className={CARD}>
        <h2 className={H2}>{L("التقييمات", "Reviews")}</h2>
        {p.reviews.items.length === 0 ? (
          <p className="m-0 text-sm text-muted-foreground">{L("بدون تقييمات بعد", "No reviews yet")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-divider p-0">
            {p.reviews.items.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 py-3 first:pt-0">
                <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                  <Rating value={r.rating} />
                  {r.authorName ? <span>{r.authorName}</span> : null}
                  <span>· {new Date(r.createdAt).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB")}</span>
                  {r.confirmedDeal && <StatusBadge tone="success">{L("صفقة مؤكدة", "Confirmed deal")}</StatusBadge>}
                </p>
                {r.comment && <p className="m-0 text-sm">{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      {!p.me?.isOwner && (
        <button type="button" onClick={() => (user ? setReporting(true) : login())} className="focus-ring flex min-h-11 items-center gap-2 self-start rounded-md px-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
          <Flag aria-hidden className="size-5" strokeWidth={1.75} />
          {L("إبلاغ", "Report")}
        </button>
      )}
      <ContactDialog contact={contact} name={p.displayName} onClose={() => setContact(null)} />
      <ReportDialog target={reporting ? { targetType: "PROVIDER", providerId: p.id } : null} onClose={() => setReporting(false)} />
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div aria-busy className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pt-6 lg:pt-10">
      <div className="skeleton h-28 rounded-xl" />
      <div className="skeleton h-36 rounded-lg" />
      <div className="skeleton h-48 rounded-lg" />
    </div>
  );
}
