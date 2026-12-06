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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Contact, type ProviderProfile } from "../_lib/api";
import { KIND_LABEL } from "../_lib/labels";
import { ContactDialog, RateBox, ReportDialog, Stars } from "../_ui/bits";
import { DealBox, TrustBadges } from "../_ui/trust";
import { contractsApi } from "../_lib/contracts";
import { DetailPageSkeleton } from "@/components/ui/list-page-skeleton";

export function ProviderProfileClient() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { L, name } = useMarket();
  const { user, sessionState } = useAuthStore();
  const [p, setP] = useState<ProviderProfile | null>(null);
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

  if (error) return <p className="mx-auto max-w-3xl px-4 py-8 text-destructive">{error}</p>;
  if (!p) return <DetailPageSkeleton />;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="flex items-center gap-4">
        {p.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.logo} alt="" className="size-20 rounded-full object-cover" />
        ) : (
          <span className="flex size-20 items-center justify-center rounded-full bg-muted text-2xl font-bold">{p.displayName.slice(0, 1)}</span>
        )}
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">{p.displayName}</h1>
          <p className="flex items-center gap-1 text-sm text-success">
            <BadgeCheck className="size-4" />
            {L(...KIND_LABEL[p.kind])} · {L("موثّق من مونترا", "Verified by Montra")}
          </p>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {p.ratingCount > 0 ? (
              <>
                <Stars value={p.rating} /> {p.rating.toFixed(1)} ({p.ratingCount})
              </>
            ) : (
              L("بدون تقييمات بعد", "No reviews yet")
            )}
            {p.responseRate != null && <span>· {L(`معدل الرد ${p.responseRate}%`, `${p.responseRate}% response rate`)}</span>}
            {p.yearsExperience ? <span>· {L(`خبرة ${p.yearsExperience} سنة`, `${p.yearsExperience} years`)}</span> : null}
          </p>
        </div>
      </div>

      <TrustBadges trust={p.trust} full />
      <TrustCard target={{ by: "provider", id: p.id }} />
      {p.bio && <p className="whitespace-pre-line">{p.bio}</p>}
      {!p.acceptingJobs && <Badge variant="warning">{L("لا يستقبل طلبات جديدة حاليًا", "Not taking new jobs right now")}</Badge>}

      {p.me?.isOwner ? (
        <p className="text-sm text-muted-foreground">
          {L("هذا ملفك.", "This is your profile.")} <Link className="text-primary underline" href="/provider">{L("لوحة مقدّم الخدمة", "Provider dashboard")}</Link>
        </p>
      ) : (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="success" onClick={onContact} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <MessageCircle />}
              {L("تواصل", "Contact")}
            </Button>
            <Button asChild variant="outline">
              <Link href="/technicians/request">{L("اطلب عروضًا من عدة فنيين", "Get offers from several technicians")}</Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{L("لا تُعرض الأرقام للعامة. يُسجَّل التواصل ويمكنك التقييم بعده.", "Numbers are never public. The contact is recorded and you can rate afterwards.")}</p>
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
        </Card>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">{L("الخدمات", "Services")}</h2>
        <div className="flex flex-wrap gap-2">
          {p.categories.map((c) => (
            <Badge key={c.id} variant="primary">{name(c)}</Badge>
          ))}
        </div>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">{L("مناطق العمل", "Coverage")}</h2>
        <p className="text-sm">{p.coversWholeCountry ? L(`كل مناطق ${name(p.country)}`, `All of ${name(p.country)}`) : p.regions.map((r) => name(r)).join(" · ")}</p>
      </section>
      {p.brands.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">{L("الماركات", "Brands")}</h2>
          <p className="text-sm">{p.brands.join(" · ")}</p>
        </section>
      )}
      {p.portfolio.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">{L("أعمال سابقة", "Past work")}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {p.portfolio.map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt="" className="aspect-[4/3] w-full rounded-md object-cover" />
            ))}
          </div>
        </section>
      )}
      <section className="space-y-2">
        <h2 className="font-semibold">{L("التقييمات", "Reviews")}</h2>
        {p.reviews.items.length === 0 && <p className="text-sm text-muted-foreground">{L("بدون تقييمات بعد", "No reviews yet")}</p>}
        {p.reviews.items.map((r) => (
          <Card key={r.id} className="space-y-1 p-3">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Stars value={r.rating} size={3} /> {r.authorName ?? ""} · {new Date(r.createdAt).toLocaleDateString("en-GB")}
              {r.confirmedDeal && <Badge variant="success">{L("صفقة مؤكدة", "Confirmed deal")}</Badge>}
            </p>
            {r.comment && <p className="text-sm">{r.comment}</p>}
          </Card>
        ))}
      </section>
      {!p.me?.isOwner && (
        <Button variant="ghost" size="sm" onClick={() => (user ? setReporting(true) : login())}>
          <Flag />
          {L("إبلاغ", "Report")}
        </Button>
      )}
      <ContactDialog contact={contact} name={p.displayName} onClose={() => setContact(null)} />
      <ReportDialog target={reporting ? { targetType: "PROVIDER", providerId: p.id } : null} onClose={() => setReporting(false)} />
    </div>
  );
}
