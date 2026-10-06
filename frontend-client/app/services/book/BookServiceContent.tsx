"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import type { CabinPaymentDetails } from "@/lib/cabin/types";
import type {
  CreateServiceRequestInput,
  ServiceBuildingType,
  ServiceCoverageRow,
  ServicesConfig,
  ServiceType,
} from "@/lib/services/types";
import { useBookingDraft } from "@/components/services/booking/useBookingDraft";
import { StepType } from "@/components/services/booking/StepType";
import { StepElevator } from "@/components/services/booking/StepElevator";
import { StepAddress, PHONE_RE, HTTP_URL_RE } from "@/components/services/booking/StepAddress";
import { StepReview, type FeeState } from "@/components/services/booking/StepReview";
import { FlowStepIndicator } from "@/components/services/booking/FlowStepIndicator";

const BUILDING_TYPES: ServiceBuildingType[] = [
  "RESIDENTIAL",
  "COMMERCIAL",
  "MEDICAL",
  "HOTEL",
  "OTHER",
];
// The login page reads `redirect` for where to send the customer back to
// (see app/login/page.tsx); no `type` on the way back since the draft
// (including the chosen type) already restores from sessionStorage.
const LOGIN_REDIRECT = "/services/book";

function todayIso() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

function isServiceType(v: string | null): v is ServiceType {
  return (
    v === "NEW_INSTALLATION" ||
    v === "REPAIR" ||
    v === "MAINTENANCE_CONTRACT" ||
    v === "MODERNIZATION"
  );
}

/**
 * Elevator details the price calculator already asked for
 * (lib/calculator/estimate.ts → bookingHref), so the customer does not type
 * them twice. Anything out of range is ignored, never guessed.
 */
function elevatorPrefill(params: URLSearchParams): Partial<CreateServiceRequestInput> {
  const out: Partial<CreateServiceRequestInput> = {};
  const int = (key: string, min: number, max: number) => {
    const n = Number(params.get(key));
    return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
  };
  const building = params.get("buildingType");
  if (building && BUILDING_TYPES.includes(building as ServiceBuildingType)) {
    out.buildingType = building as ServiceBuildingType;
  }
  const floors = int("floors", 1, 200);
  if (floors !== undefined) out.floors = floors;
  const stops = int("stops", 2, 200);
  if (stops !== undefined) out.stops = stops;
  const capacity = int("capacityKg", 100, 5000);
  if (capacity !== undefined) out.capacityKg = capacity;
  const door = params.get("doorType")?.trim();
  if (door && door.length <= 60) out.doorType = door;
  return out;
}

const STEP_LABELS = [
  { n: 1, ar: "نوع الخدمة", en: "Service type" },
  { n: 2, ar: "تفاصيل الأسانسير", en: "Elevator details" },
  { n: 3, ar: "العنوان والتواصل", en: "Address & contact" },
  { n: 4, ar: "المراجعة والدفع", en: "Review & payment" },
];

export function BookServiceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const { user, fetchUser } = useAuthStore();

  const { draft, hydrated, update, clear } = useBookingDraft();
  const [step, setStep] = useState(1);
  const [initialized, setInitialized] = useState(false);
  // Reveals a step's required-field errors after a failed "التالي" attempt,
  // instead of shouting at a fresh form (see BookServiceContent.handleNext).
  const [showErrors, setShowErrors] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const [config, setConfig] = useState<ServicesConfig | null>(null);
  const [paymentDetails, setPaymentDetails] = useState<CabinPaymentDetails | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptReference, setReceiptReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [coverage, setCoverage] = useState<ServiceCoverageRow[] | null>(null);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [coverageError, setCoverageError] = useState<string | null>(null);
  const [coverageRetry, setCoverageRetry] = useState(0);

  // Fees, deposit percent, emergency phone — anonymous, no bank details here.
  useEffect(() => {
    apiClient
      .getServicesConfig()
      .then(setConfig)
      .catch(() => setConfig(null));
  }, []);

  // Governorates Montra serves for the chosen type, each with its resolved
  // fee — the booking select (step 3) is populated from this, and it also
  // drives the fee shown in steps 3/4 and the summary. Refetches whenever
  // the customer changes the service type (back on step 1) or hits "حاول
  // تاني" after a failed load.
  useEffect(() => {
    if (!draft.type) {
      setCoverage(null);
      return;
    }
    let cancelled = false;
    setCoverageLoading(true);
    setCoverageError(null);
    apiClient
      .getServiceCoverage(draft.type)
      .then((rows) => {
        if (!cancelled) setCoverage(rows);
      })
      .catch(() => {
        if (!cancelled) {
          setCoverage(null);
          setCoverageError(
            L("تعذر تحميل قائمة المحافظات المتاحة.", "Couldn't load the available governorates."),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setCoverageLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.type, coverageRetry]);

  // A sessionStorage draft can hold a `sectionId` for a governorate that has
  // since been disabled (for this type) or closed entirely, or one left over
  // from before this coverage list existed at all — either way it's no
  // longer in the freshly-fetched list. Clear it instead of letting the
  // customer submit into a governorate the server will reject, or worse,
  // silently keep showing a stale fee.
  useEffect(() => {
    if (!coverage) return;
    if (draft.sectionId && !coverage.some((row) => row.sectionId === draft.sectionId)) {
      update({ sectionId: undefined });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coverage]);

  // Resume position: a saved `_step` (set right before a login round-trip,
  // or just from having left the wizard mid-way this session) wins over the
  // `?type=` query, which otherwise preselects the type and skips to step 2.
  useEffect(() => {
    if (!hydrated || initialized) return;
    if (draft._step && draft._step >= 1 && draft._step <= 4) {
      setStep(draft._step);
      setInitialized(true);
      return;
    }
    const qType = searchParams.get("type");
    if (isServiceType(qType)) {
      update({ type: qType, ...elevatorPrefill(searchParams) });
      setStep(2);
    }
    setInitialized(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, initialized]);

  // Prefill contact details from the logged-in user, without overwriting
  // anything the customer already typed into the draft.
  useEffect(() => {
    if (!user || !hydrated) return;
    if (!draft.contactName && !draft.contactPhone) {
      update({
        contactName: user.name || undefined,
        contactPhone: user.phone || undefined,
      });
    } else if (!draft.contactName || !draft.contactPhone) {
      update({
        contactName: draft.contactName || user.name || undefined,
        contactPhone: draft.contactPhone || user.phone || undefined,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, hydrated]);

  // Payment details require login — only fetched once step 4 is reached
  // with a known session.
  useEffect(() => {
    if (step !== 4 || !user) return;
    let active = true;
    apiClient
      .getServicePaymentDetails()
      .then((d) => {
        if (active) setPaymentDetails(d);
      })
      .catch(() => {
        if (active) setPaymentDetails(null);
      });
    return () => {
      active = false;
    };
    // Depend on the id, not the `user` object reference, so this doesn't
    // refetch on every unrelated auth-store update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, user?.id]);

  const goToStep = (next: number) => {
    setStep(next);
    setShowErrors(false);
    update({ _step: next });
  };

  // The fee is now per-governorate (governorate coverage, 2026-09-22), not a
  // single global default — resolved from the coverage row the customer
  // picked in step 3. Recomputes live if they change governorate, so step
  // 4's summary never shows a stale fee.
  const governorateRow = coverage?.find((row) => row.sectionId === draft.sectionId) ?? null;
  const fee = governorateRow?.fee ?? null;
  const governorateLabel = governorateRow
    ? locale === "ar"
      ? governorateRow.nameAr || governorateRow.name
      : governorateRow.name
    : null;
  // Step 4 must never show "٠ ج.م" as if the inspection were free — it means
  // one of: the coverage list is still in flight (direct reload landing on
  // step 4), it failed to load, or `draft.sectionId` doesn't resolve to a row
  // in it at all. The last case covers both an old-format draft that only
  // ever had a free-text `governorate` (pre-coverage) and a valid-looking
  // sectionId the "clear stale sectionId" effect above is about to null out
  // because the admin has since disabled that governorate/type. StepReview
  // renders a skeleton, an error, or an explicit "pick another governorate"
  // notice for these instead of a fee.
  const feeState: FeeState = coverageError
    ? "error"
    : coverageLoading || !coverage
      ? "loading"
      : governorateRow
        ? "ready"
        : "unavailable";

  const step1Valid = !!draft.type;

  const step2Valid = useMemo(() => {
    if (!draft.buildingType || !BUILDING_TYPES.includes(draft.buildingType)) return false;
    if (
      draft.floors == null ||
      !Number.isInteger(draft.floors) ||
      draft.floors < 1 ||
      draft.floors > 200
    )
      return false;
    if (
      draft.stops != null &&
      (!Number.isInteger(draft.stops) || draft.stops < 2 || draft.stops > 200)
    )
      return false;
    if (draft.type === "REPAIR" && !(draft.problemDescription ?? "").trim()) return false;
    if ((draft.problemDescription ?? "").length > 3000) return false;
    return true;
  }, [draft.buildingType, draft.floors, draft.stops, draft.problemDescription, draft.type]);

  const step3Valid = useMemo(() => {
    if (!draft.sectionId) return false;
    if (!draft.city || !draft.city.trim() || draft.city.length > 80) return false;
    if (!draft.street || draft.street.trim().length < 3 || draft.street.length > 300) return false;
    if (!draft.contactName || draft.contactName.trim().length < 2 || draft.contactName.length > 120)
      return false;
    if (!draft.contactPhone || !PHONE_RE.test(draft.contactPhone)) return false;
    if (draft.altPhone && !PHONE_RE.test(draft.altPhone)) return false;
    if (draft.whatsapp && !PHONE_RE.test(draft.whatsapp)) return false;
    if (draft.mapUrl && (!HTTP_URL_RE.test(draft.mapUrl) || draft.mapUrl.length > 500)) return false;
    if (draft.preferredDate && draft.preferredDate < todayIso()) return false;
    return true;
  }, [
    draft.sectionId,
    draft.city,
    draft.street,
    draft.contactName,
    draft.contactPhone,
    draft.altPhone,
    draft.whatsapp,
    draft.mapUrl,
    draft.preferredDate,
  ]);

  const buildPayload = (): CreateServiceRequestInput | null => {
    if (!draft.type || !draft.buildingType || draft.floors == null) return null;
    if (!draft.sectionId || !draft.city || !draft.street) return null;
    if (!draft.contactName || !draft.contactPhone) return null;
    return {
      type: draft.type,
      buildingType: draft.buildingType,
      floors: draft.floors,
      stops: draft.stops,
      capacityKg: draft.capacityKg,
      doorType: draft.doorType || undefined,
      existingBrand: draft.existingBrand || undefined,
      problemDescription: draft.problemDescription || undefined,
      photoUrls: draft.photoUrls && draft.photoUrls.length > 0 ? draft.photoUrls : undefined,
      sectionId: draft.sectionId,
      city: draft.city,
      street: draft.street,
      landmark: draft.landmark || undefined,
      mapUrl: draft.mapUrl || undefined,
      contactName: draft.contactName,
      contactPhone: draft.contactPhone,
      altPhone: draft.altPhone || undefined,
      whatsapp: draft.whatsapp || undefined,
      preferredDate: draft.preferredDate || undefined,
      preferredSlot: draft.preferredSlot,
    };
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    const payload = buildPayload();
    if (!payload) {
      setSubmitError(
        L("في بيانات ناقصة — راجع الخطوات السابقة.", "Some details are missing — check the earlier steps."),
      );
      return;
    }

    setSubmitting(true);
    try {
      const currentUser = user ?? (await fetchUser());
      if (!currentUser) {
        // Keep the draft (with its current step) and resume at review after login.
        update({ _step: 4 });
        router.push(`/login?redirect=${encodeURIComponent(LOGIN_REDIRECT)}`);
        return;
      }

      const request = await apiClient.createServiceRequest(payload);

      if (receiptFile) {
        try {
          const uploaded = await apiClient.uploadReceipt(receiptFile);
          if (uploaded?.url) {
            await apiClient.submitServiceReceipt(request.id, {
              receiptUrl: uploaded.url,
              reference: receiptReference.trim() || undefined,
            });
          }
        } catch {
          // The booking itself already went through — let the customer
          // retry the receipt from the request detail page instead of
          // losing the whole submission over a failed upload.
        }
      }

      clear();
      router.push(`/service-requests/${request.id}?new=1`);
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setSubmitError(
        message || L("تعذر تأكيد الحجز. حاول تاني.", "Couldn't confirm the booking. Please try again."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const currentStepValid =
    step === 1 ? step1Valid : step === 2 ? step2Valid : step === 3 ? step3Valid : true;

  // "التالي" is always clickable (never silently disabled) — an invalid
  // click reveals every required-field error on the current step instead
  // and scrolls to the first one, rather than leaving the customer to guess
  // which field is missing.
  const handleNext = () => {
    if (!currentStepValid) {
      setShowErrors(true);
      requestAnimationFrame(() => {
        const firstError = contentRef.current?.querySelector<HTMLElement>('[data-invalid="true"]');
        if (!firstError) return;
        firstError.scrollIntoView({ behavior: "smooth", block: "center" });
        const target = firstError.previousElementSibling as HTMLElement | null;
        target?.focus?.();
      });
      return;
    }
    goToStep(step + 1);
  };

  if (!hydrated || !initialized) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-8 sm:px-6 md:py-12 lg:px-8" aria-busy="true">
        <span className="sr-only">{L("جارٍ التحميل…", "Loading…")}</span>
        <Skeleton className="h-9 w-48" />
        <Skeleton className="mt-3 h-5 w-72 max-w-full" />
        <Skeleton className="mt-8 h-10 w-full" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-40 w-full rounded-md" />
          <Skeleton className="h-40 w-full rounded-md" />
        </div>
      </div>
    );
  }

  // Step 4's "تأكيد الحجز" exists only once the fee is resolved — the same
  // condition StepReview uses for its inline (md+) button.
  const canSubmit = step === 4 && feeState === "ready" && fee != null;
  const stepLabels = STEP_LABELS.map((s) => (locale === "ar" ? s.ar : s.en));

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8 sm:px-6 md:py-12 lg:px-8">
      <PageHeader
        className="mb-6 md:mb-8"
        title={L("احجز معاينة", "Book an inspection")}
        description={L(
          "أربع خطوات بسيطة، وميعاد المعاينة بيتأكد بعد دفع رسومها.",
          "Four simple steps — the visit is confirmed once the fee is paid.",
        )}
      />

      <FlowStepIndicator
        steps={stepLabels}
        current={step}
        ariaLabel={L("خطوات الحجز", "Booking steps")}
      />

      <div className="mt-8" ref={contentRef}>
        {step === 1 && (
          <StepType
            config={config}
            value={draft.type}
            onChange={(type) => update({ type })}
            showErrors={showErrors}
          />
        )}
        {step === 2 && (
          <StepElevator
            type={draft.type}
            value={draft}
            onChange={(patch) => update(patch)}
            showErrors={showErrors}
            capacityUnknown={!!draft._capacityUnknown}
            onCapacityUnknownChange={(unknown) => update({ _capacityUnknown: unknown })}
            isLoggedIn={!!user}
          />
        )}
        {step === 3 && (
          <StepAddress
            value={draft}
            onChange={(patch) => update(patch)}
            showErrors={showErrors}
            coverage={coverage}
            coverageLoading={coverageLoading}
            coverageError={coverageError}
            onRetryCoverage={() => setCoverageRetry((n) => n + 1)}
          />
        )}
        {step === 4 && (
          <StepReview
            draft={draft}
            fee={fee}
            feeState={feeState}
            governorateLabel={governorateLabel}
            isLoggedIn={!!user}
            paymentDetails={paymentDetails}
            submitting={submitting}
            error={submitError}
            reference={receiptReference}
            onReferenceChange={setReceiptReference}
            onReceiptChange={setReceiptFile}
            onSubmit={handleSubmit}
            onBackToAddress={() => goToStep(3)}
          />
        )}
      </div>

      {/* Inline navigation from md up; phones get the same buttons (same
          handlers, same guards) in the sticky bar below. */}
      {step < 4 && (
        <div className="mt-8 hidden items-center justify-between border-t border-border pt-6 md:flex">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={step === 1}
            onClick={() => goToStep(step - 1)}
          >
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {L("السابق", "Back")}
          </Button>
          <Button type="button" variant="electric" size="lg" onClick={handleNext}>
            {L("التالي", "Next")}
            <ArrowRight className="size-4 rtl:rotate-180" />
          </Button>
        </div>
      )}
      {step === 4 && (
        <div className="mt-6 hidden border-t border-border pt-6 md:block">
          <Button type="button" variant="ghost" onClick={() => goToStep(3)}>
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {L("رجوع للتعديل", "Back to edit")}
          </Button>
        </div>
      )}

      <StickyActionBar>
        {step < 4 ? (
          <>
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={() => goToStep(step - 1)}
              >
                <ArrowLeft className="size-4 rtl:rotate-180" />
                {L("السابق", "Back")}
              </Button>
            )}
            <Button type="button" variant="electric" size="touch" onClick={handleNext}>
              {L("التالي", "Next")}
              <ArrowRight className="size-4 rtl:rotate-180" />
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => goToStep(3)}
            >
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {L("رجوع للتعديل", "Back to edit")}
            </Button>
            {canSubmit && (
              <Button
                type="button"
                variant="electric"
                size="touch"
                disabled={submitting}
                onClick={handleSubmit}
              >
                {submitting && <Loader2 className="size-4 animate-spin" />}
                {submitting ? L("جارٍ التأكيد…", "Confirming…") : L("تأكيد الحجز", "Confirm booking")}
              </Button>
            )}
          </>
        )}
      </StickyActionBar>
    </div>
  );
}
