"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { AlertOctagon, AlertTriangle, ArrowLeft, Loader2, CheckCircle2, Clock, DraftingCompass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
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
import { FlowStepIndicator } from "@/components/services/booking/FlowStepIndicator";
import { cabinCarriesDoorLeaves } from "@/lib/cabin/geometry";
import type { DoorOpening } from "@/lib/cabin/types";
import { formatCurrency } from "@/lib/utils";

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
    <div className="container mx-auto max-w-3xl px-4 py-8 sm:px-6 md:py-12 lg:px-8" aria-busy="true">
      <Skeleton className="mb-2 h-4 w-28" />
      <Skeleton className="mb-6 h-9 w-56" />
      <Skeleton className="mb-8 h-10 w-full" />
      <Skeleton className="h-72 w-full rounded-md" />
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

  const handleSubmit = async () => {
    if (blocked) return;
    if (!user) {
      router.push("/login?redirect=/design-cabin/review");
      return;
    }
    setSubmitting(true);
    try {
      const input = buildInput();
      const name = designName.trim();
      // Order the studio's saved draft rather than a duplicate of it. A design
      // that was already ordered (400) or deleted (404) can't be — create a
      // fresh one, as for a design that was never saved.
      let designId: string | null = null;
      const savedId = useCabinDesignStore.getState().savedDesignId;
      if (savedId) {
        try {
          designId = (await apiClient.updateCabinDesign(savedId, { ...input, name })).id;
        } catch (err) {
          if (!isStaleDesignError(err)) throw err;
        }
      }
      if (!designId) {
        designId = (await apiClient.createCabinDesign({ ...input, name: name || undefined })).id;
      }
      const order = await apiClient.submitCabinDesign(designId, { notes: notes || undefined });
      reset();
      toast.success(L("طلبك اتسجّل", "Your order is placed"));
      router.push(`/cabin-orders/${order.id}`);
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message || L("مانفعش نسجّل الطلب", "We could not place your order"),
      );
      setSubmitting(false);
    }
  };

  const submitLabel = submitting ? (
    <>
      <Loader2 className="size-4 animate-spin" />
      {L("بنسجّل…", "Placing…")}
    </>
  ) : (
    <>
      <CheckCircle2 className="size-4" />
      {blocked
        ? L("صحّح التصميم الأول", "Fix the design first")
        : user
          ? L("أكّد الطلب", "Place the order")
          : L("سجّل الدخول عشان تأكّد", "Log in to place the order")}
    </>
  );

  // Phone sticky bar only: the same states as `submitLabel`, shorter words.
  const stickyLabel = submitting ? (
    submitLabel
  ) : (
    <>
      <CheckCircle2 className="size-4" />
      {blocked
        ? L("عدّل التصميم", "Fix design")
        : user
          ? L("أكّد الطلب", "Place the order")
          : L("سجّل دخولك", "Log in")}
    </>
  );

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8 sm:px-6 md:py-12 lg:px-8">
      <PageHeader
        className="mb-6 md:mb-8"
        breadcrumb={
          <p className="text-caption font-semibold text-muted-foreground">
            {L("استوديو الكبائن", "Cabin Studio")}
          </p>
        }
        title={L("مراجعة وتأكيد", "Review & confirm")}
        actions={
          <Button asChild variant="ghost" size="lg" className="-ms-3 sm:ms-0">
            <Link href="/studio">
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {L("تعديل التصميم", "Edit design")}
            </Link>
          </Button>
        }
      />

      {/* Display-only: the design is done in the studio, this page is the
          review, and the order page carries production and tracking. */}
      <FlowStepIndicator
        className="mb-8"
        steps={[
          L("التصميم", "Design"),
          L("المراجعة والتأكيد", "Review & confirm"),
          L("التصنيع والمتابعة", "Production & tracking"),
        ]}
        current={2}
        ariaLabel={L("خطوات طلب الكابينة", "Cabin order steps")}
      />

      {blocked && (
        <Card className="mb-6 border-destructive/30 bg-destructive-soft" role="alert">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex gap-3">
              <AlertOctagon className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
              <div>
                <p className="text-small font-semibold text-destructive">
                  {L("لازم تصحّح التصميم قبل الطلب", "Fix the design before ordering")}
                </p>
                <ul className="mt-1.5 list-disc space-y-1 ps-4 text-small text-foreground">
                  {errors.map((c) => (
                    <li key={c.code}>{c.message[locale]}</li>
                  ))}
                </ul>
              </div>
            </div>
            <Button asChild variant="outline" size="lg" className="shrink-0 self-start bg-card">
              <Link href={FIX_HREF}>
                <DraftingCompass className="size-4" />
                {L("صحّح في الاستوديو", "Fix in Studio")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {quoteError && (
        <Card className="border-destructive/30 bg-destructive-soft">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-small text-destructive">{quoteError}</span>
            <Button asChild variant="outline" size="lg" className="shrink-0 self-start sm:self-auto">
              <Link href="/studio">{L("عدّل اختياراتك", "Change your choices")}</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {!quote && !quoteError && <Skeleton className="h-72 w-full rounded-md" />}

      {summary && quote && (
        <div className="space-y-6">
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
              <CardContent className="flex gap-3 p-5">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
                <div>
                  <p className="text-small font-semibold text-foreground">
                    {L("ملاحظات هندسية — مش هتمنع الطلب", "Engineering notes — these won't stop your order")}
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 ps-4 text-small text-muted-foreground">
                    {warnings.map((c) => (
                      <li key={c.code}>{c.message[locale]}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-5">
              <CabinDesignSummary data={summary} />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <label className="block">
                <span className="mb-1 block text-small font-medium text-foreground">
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
            <CardContent className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="text-small font-medium text-muted-foreground">
                  {L("سعرك", "Your price")}
                </span>
                <span className="text-h2 font-bold tabular-nums text-foreground">
                  {formatCurrency(quote.total, locale, quote.currency)}
                </span>
              </div>

              <p className="mt-1 inline-flex items-center gap-1.5 text-caption text-muted-foreground">
                <Clock className="size-3.5 shrink-0" />
                {L(
                  `التسليم خلال ${quote.estimatedLeadTimeDays} يوم تقريبًا`,
                  `Ready in about ${quote.estimatedLeadTimeDays} days`,
                )}
              </p>

              <p className="mt-3 rounded-md bg-surface p-3 text-caption leading-relaxed text-muted-foreground">
                {L(
                  "السعر ده مثبّت. إحنا اللي بنختار المصنع اللي هينفّذ، ولو اعتذر بنحوّلها لغيره — من غير ما يتغير سعرك أو معادك.",
                  "This price is locked. We choose the factory that builds it, and if one cannot take it we move it to another — your price and your date do not change.",
                )}
              </p>

              {/* md+ only: phones get the same button (same handler, same
                  `submitting || blocked` guard) in the sticky bar below. */}
              <Button
                className="mt-4 hidden w-full md:inline-flex"
                size="lg"
                variant="electric"
                disabled={submitting || blocked}
                onClick={handleSubmit}
              >
                {submitLabel}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {summary && quote && (
        <StickyActionBar>
          {/* The price never truncates: no min-w-0, so the column keeps its
              content width (min-width:auto) against the bar's flex-1. */}
          <div className="flex shrink-0 flex-col justify-center">
            <span className="whitespace-nowrap text-caption text-muted-foreground">{L("سعرك", "Your price")}</span>
            <span className="whitespace-nowrap text-h3 font-bold tabular-nums text-foreground">
              {formatCurrency(quote.total, locale, quote.currency)}
            </span>
          </div>
          {/* Same handler and guard as the md+ button; shorter labels so the
              price keeps its room, and the label may wrap rather than clip. */}
          <Button
            size="touch"
            variant="electric"
            className="h-auto min-h-11 whitespace-normal py-2 text-center leading-tight"
            disabled={submitting || blocked}
            onClick={handleSubmit}
          >
            {stickyLabel}
          </Button>
        </StickyActionBar>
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
          {autoLoad && <span className="ms-1.5 text-caption font-normal text-muted-foreground">({t("eng.auto")})</span>}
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
      <CardContent className="p-5">
        <p className="text-caption font-medium text-muted-foreground">{L("اسم التصميم", "Design name")}</p>
        <h2 className="mt-0.5 break-words text-h3 font-semibold text-foreground">{name}</h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-4 md:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="text-caption text-muted-foreground">{f.label}</dt>
              <dd className="mt-1 text-small font-semibold text-foreground">{f.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
