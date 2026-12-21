"use client";

import { Price } from "@/components/v2/Price";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { AlertOctagon, AlertTriangle, ArrowLeft, Loader2, CheckCircle2, Clock, DraftingCompass, Factory } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { QUOTE_THROTTLED, useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { isStaleDesignError } from "@/lib/cabin/saved-designs";
import { CabinDesignSummary, type CabinSummaryData } from "@/components/cabin/CabinDesignSummary";
import { ELEVATOR_TYPES } from "@/components/studio/tools";
import { useEngineering } from "@/components/studio/useEngineering";
import { useStoresHydrated } from "@/components/studio/useStoresHydrated";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { cabinCarriesDoorLeaves } from "@/lib/cabin/geometry";
import type { DoorOpening } from "@/lib/cabin/types";
import { isInMontraApp, postToApp } from "@/lib/studio/app-bridge";

/** Where "Fix in Studio" lands: Pro, with the engineering checks open. */
const FIX_HREF = "/studio?mode=pro&tool=engineering";

export default function ReviewCabinPage() {
  // The design lives in browser storage: render it only once it has been read
  // back, so the server's markup and the first client render agree.
  const hydrated = useStoresHydrated();
  return hydrated ? <ReviewCabin /> : <ReviewSkeleton />;
}

function ReviewSkeleton() {
  return (
    <div className="container mx-auto max-w-4xl px-3 py-7 sm:px-5 lg:px-8 lg:py-14" aria-busy="true">
      <Skeleton className="mb-2 h-4 w-28" />
      <Skeleton className="mb-6 h-8 w-56" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}

function ReviewCabin() {
  const router = useRouter();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const t = useStudioText();

  const user = useAuthStore((s) => s.user);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const quote = useCabinDesignStore((s) => s.quote);
  const quoteErrorRaw = useCabinDesignStore((s) => s.quoteError);
  // A rate-limited quote shows localized "retrying shortly" text, never the raw 429 message.
  const quoteError = quoteErrorRaw === QUOTE_THROTTLED ? t("price.throttled") : quoteErrorRaw;
  const refreshQuote = useCabinDesignStore((s) => s.refreshQuote);
  const loadCatalog = useCabinDesignStore((s) => s.loadCatalog);
  const buildInput = useCabinDesignStore((s) => s.buildInput);
  const cop = useCabinDesignStore((s) => s.cop);
  const validate = useCabinDesignStore((s) => s.validate);
  const reset = useCabinDesignStore((s) => s.reset);
  const designName = useCabinDesignStore((s) => s.designName);
  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const ratedLoadKg = useCabinDesignStore((s) => s.ratedLoadKg);
  const defaultOpening = useCabinDesignStore((s) => s.profile().defaults.opening);

  const engineering = useEngineering();
  const errors = engineering.checks.filter((c) => c.level === "error");
  const warnings = engineering.checks.filter((c) => c.level === "warning");
  const blocked = engineering.worst === "error";

  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // The engineering checks and limits shown here must be the API's, not the
  // bundled fallback copy — a direct visit or reload lands here without the
  // studio having fetched them.
  useEffect(() => {
    if (!useCabinDesignStore.getState().profiles) void useCabinDesignStore.getState().loadProfiles();
  }, []);

  useEffect(() => {
    if (!catalog) {
      void loadCatalog();
      return;
    }
    if (!validate().ok) {
      router.replace("/studio");
      return;
    }
    // Re-price on arrival: a price-book change between designing and reviewing
    // must show here, not surprise the customer after they commit.
    void refreshQuote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog]);

  /** The design as chosen, in catalog order, with each line's charge attached. */
  const summary: CabinSummaryData | null = useMemo(() => {
    if (!quote) return null;
    return {
      elevatorType,
      dimensions,
      doors,
      cop,
      currency: quote.currency,
      rows: quote.lines.map((line) => ({
        groupCode: line.groupCode,
        groupName: line.groupName,
        groupNameAr: line.groupNameAr,
        optionName: line.optionName,
        optionNameAr: line.optionNameAr,
        amount: line.amount,
      })),
    };
  }, [quote, elevatorType, dimensions, doors, cop]);

  const [asking, setAsking] = useState(false);

  /** Signed in, or sent to sign in (native inside the Montra app, lib/studio/app-bridge.ts). */
  const requireUser = () => {
    if (user) return true;
    if (isInMontraApp()) postToApp({ type: "auth-required" });
    else router.push("/login?redirect=/design-cabin/review");
    return false;
  };

  /**
   * Saves the studio's design: the saved draft rather than a duplicate of it. A design
   * that was already ordered (400) or deleted (404) can't be — create a fresh one.
   */
  const saveDesign = async () => {
    const input = buildInput();
    const name = designName.trim();
    const savedId = useCabinDesignStore.getState().savedDesignId;
    if (savedId) {
      try {
        return (await apiClient.updateCabinDesign(savedId, { ...input, name })).id;
      } catch (err) {
        if (!isStaleDesignError(err)) throw err;
      }
    }
    return (await apiClient.createCabinDesign({ ...input, name: name || undefined })).id;
  };

  /**
   * «اطلب عروض أسعار من المصانع» (owner 2026-12-21): the design goes to the cabin
   * factories as a free request for quotes; each sends its own price and date, and the
   * customer compares and picks on the request page. Works even when no factory can
   * price the design automatically.
   */
  const handleQuotes = async () => {
    if (blocked || !requireUser()) return;
    setAsking(true);
    try {
      const designId = await saveDesign();
      const { tenderId } = await apiClient.requestCabinFactoryOffers(designId);
      toast.success(L("أرسلنا تصميمك إلى المصانع، وستصلك عروضهم هنا", "Your design went to the factories; their offers will arrive here"));
      router.push(`/tenders/${tenderId}`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || L("تعذّر إرسال الطلب إلى المصانع", "We could not send the request to the factories"));
      setAsking(false);
    }
  };

  const handleSubmit = async () => {
    if (blocked || !requireUser()) return;
    setSubmitting(true);
    try {
      const designId = await saveDesign();
      const order = await apiClient.submitCabinDesign(designId, { notes: notes || undefined });
      reset();
      toast.success(L("تم تسجيل طلبك", "Your order is placed"));
      // Inside the Montra app the app opens its own cabin order screen.
      if (isInMontraApp()) postToApp({ type: "order-created", orderId: order.id });
      else router.push(`/cabin-orders/${order.id}`);
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message || L("تعذّر تسجيل الطلب", "We could not place your order"),
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto max-w-4xl px-3 py-7 sm:px-5 lg:px-8 lg:py-14">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="mb-2 text-[13px] font-medium text-text-muted">
            {t("studio.fullName")}
          </p>
          <h1 className="text-[22px] font-bold leading-[1.35] text-foreground">
            {L("مراجعة وتأكيد", "Review & confirm")}
          </h1>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/studio">
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {L("تعديل التصميم", "Edit design")}
          </Link>
        </Button>
      </div>

      {blocked && (
        <Card className="mb-6 border-destructive/30 bg-destructive-soft" role="alert">
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex gap-3">
              <AlertOctagon className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-destructive">
                  {L("صحّح التصميم قبل الطلب", "Fix the design before ordering")}
                </p>
                <ul className="mt-1.5 list-disc space-y-1 ps-4 text-sm text-foreground">
                  {errors.map((c) => (
                    <li key={c.code}>{c.message[locale]}</li>
                  ))}
                </ul>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0 self-start bg-card">
              <Link href={FIX_HREF}>
                <DraftingCompass className="size-4" />
                {L("صحّح في الاستوديو", "Fix in Studio")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {quoteError && (
        quoteErrorRaw === QUOTE_THROTTLED ? (
          <Card className="border-destructive/30 bg-destructive-soft">
            <CardContent className="p-4 text-sm text-destructive">{quoteError}</CardContent>
          </Card>
        ) : (
          // No automatic price (no factory prices this design yet): the factories quote it instead.
          <Card>
            <CardContent className="flex flex-col gap-3 p-4">
              <p className="m-0 text-[15px] font-semibold text-foreground">
                {L("لا يوجد سعر فوري لهذا التصميم الآن", "No instant price for this design right now")}
              </p>
              <p className="m-0 text-sm leading-relaxed text-muted-foreground">
                {L(
                  "أرسله إلى مصانع الكبائن الموثّقة، وكل مصنع يرسل لك سعره وموعد التسليم، فتقارن وتختار. الطلب مجاني.",
                  "Send it to the verified cabin factories: each sends you its price and delivery date, and you compare and choose. It is free.",
                )}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button variant="electric" size="lg" disabled={asking || blocked} onClick={handleQuotes} className="sm:flex-1">
                  {asking ? <Loader2 className="size-4 animate-spin" /> : <Factory className="size-4" />}
                  {user ? L("اطلب عروض أسعار من المصانع", "Ask factories for quotes") : L("سجّل الدخول واطلب عروض الأسعار", "Log in to ask for quotes")}
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/studio">{L("عدّل اختياراتك", "Change your choices")}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )
      )}

      {!quote && !quoteError && <Skeleton className="h-72 w-full rounded-xl" />}

      {summary && quote && (
        <div className="space-y-4">
          <DesignFacts
            name={designName.trim() || t("design.untitled")}
            type={elevatorType}
            loadKg={ratedLoadKg ?? engineering.recommendedLoadKg}
            autoLoad={ratedLoadKg === null}
            persons={engineering.persons}
            openings={[...new Set(doors.map((d) => d.opening ?? defaultOpening))]}
            doorCount={doors.length}
          />

          {warnings.length > 0 && (
            <Card className="border-warning/30 bg-warning-soft">
              <CardContent className="flex gap-3 p-4">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {L("ملاحظات هندسية — لن تمنع الطلب", "Engineering notes — these won't stop your order")}
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 ps-4 text-sm text-muted-foreground">
                    {warnings.map((c) => (
                      <li key={c.code}>{c.message[locale]}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-4">
              <CabinDesignSummary data={summary} />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-foreground">
                  {L("ملاحظات (اختياري)", "Notes (optional)")}
                </span>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder={L(
                    "أي تفاصيل إضافية تخص التصنيع…",
                    "Anything else we should know about the build…",
                  )}
                />
              </label>
            </CardContent>
          </Card>

          <Card className="border-primary/20">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">
                  {L("سعرك", "Your price")}
                </span>
                <Price amount={quote.total} currency={quote.currency || "EGP"} size="lg" className="text-foreground" />
              </div>

              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-4" aria-hidden />
                {L(
                  `التسليم خلال ${quote.estimatedLeadTimeDays} يوم تقريبًا`,
                  `Ready in about ${quote.estimatedLeadTimeDays} days`,
                )}
              </p>

              <p className="mt-3 rounded-md bg-surface p-3 text-xs text-muted-foreground">
                {L(
                  "هذا السعر مثبّت ويشمل تصنيع الكابينة وتسليمها، ولا يشمل التركيب: يركّبها فنيّك أو شركتك بعد الاستلام. نسند الطلب إلى مصنع كبائن موثّق، وإن اعتذر نحوّله إلى غيره دون أن يتغير سعرك أو موعدك.",
                  "This price is locked and covers building and delivering the cabin, not installing it: your technician or company installs it on delivery. We assign the order to a verified cabin factory, and if one cannot take it we move it to another; your price and date do not change.",
                )}
              </p>

              <Button
                className="mt-4 w-full"
                size="lg"
                variant="electric"
                disabled={submitting || blocked}
                onClick={handleSubmit}
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {L("جارٍ تسجيل الطلب…", "Placing…")}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-4" />
                    {blocked
                      ? L("صحّح التصميم أولًا", "Fix the design first")
                      : user
                        ? L("أكّد الطلب", "Place the order")
                        : L("سجّل الدخول لتأكيد الطلب", "Log in to place the order")}
                  </>
                )}
              </Button>

              <div className="mt-3 border-t border-divider pt-3 text-center">
                <p className="m-0 mb-2 text-xs text-muted-foreground">
                  {L("تريد مقارنة أسعار أكثر من مصنع؟", "Want to compare several factories' prices?")}
                </p>
                <Button variant="outline" className="w-full" disabled={asking || submitting || blocked} onClick={handleQuotes}>
                  {asking ? <Loader2 className="size-4 animate-spin" /> : <Factory className="size-4" />}
                  {L("اطلب عروض أسعار من المصانع", "Ask factories for quotes")}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

/** The design at a glance: what the customer is about to order. */
function DesignFacts({
  name,
  type,
  loadKg,
  autoLoad,
  persons,
  openings,
  doorCount,
}: {
  name: string;
  type: (typeof ELEVATOR_TYPES)[number]["id"];
  loadKg: number;
  autoLoad: boolean;
  persons: number;
  openings: DoorOpening[];
  doorCount: number;
}) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const t = useStudioText();
  const typeDef = ELEVATOR_TYPES.find((x) => x.id === type) ?? ELEVATOR_TYPES[0];
  const TypeIcon = typeDef.icon;

  const facts: Array<{ label: string; value: ReactNode }> = [
    {
      label: L("نوع المصعد", "Elevator type"),
      value: (
        <span className="inline-flex items-center gap-1.5">
          <TypeIcon className="size-4 text-primary" aria-hidden />
          {t(typeDef.label)}
        </span>
      ),
    },
    {
      label: L("الحمولة المقرّرة", "Rated load"),
      value: (
        <span>
          <span dir="ltr" className="tabular-nums">
            {loadKg} {t("unit.kg")}
          </span>
          {autoLoad && <span className="ms-1.5 text-xs font-normal text-muted-foreground">({t("eng.auto")})</span>}
        </span>
      ),
    },
    {
      label: L("عدد الأشخاص", "Persons"),
      value: (
        <span dir="ltr" className="tabular-nums">
          {persons}
        </span>
      ),
    },
    {
      // Only a HOME car carries its own door; on the other types the opening
      // type is the landing door's.
      label: cabinCarriesDoorLeaves(type)
        ? doorCount === 1
          ? L("الباب", "Door")
          : L(`الأبواب (${doorCount})`, `Doors (${doorCount})`)
        : doorCount === 1
          ? t("doors.landingShort")
          : L(`أبواب الأدوار (${doorCount})`, `Landing doors (${doorCount})`),
      value: openings.map((o) => t(`opening.${o}`)).join(L("، ", ", ")),
    },
  ];

  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium text-text-muted">{L("اسم التصميم", "Design name")}</p>
        <h2 className="mt-1 text-lg font-bold text-foreground">{name}</h2>
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="text-xs text-muted-foreground">{f.label}</dt>
              <dd className="mt-1 text-sm font-medium text-foreground">{f.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
