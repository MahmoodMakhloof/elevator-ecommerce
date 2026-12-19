"use client";

import * as React from "react";
import { toast } from "react-hot-toast";
import { AlertTriangle, Boxes, CheckCircle2, Info, Ruler, Save, Undo2 } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { EmptyState, ErrorState, LoadingState, PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n, type Messages } from "@/lib/i18n";
import type {
  CabinOptionPriceInput,
  CabinPriceBook,
  CabinPriceBookGroup,
  CabinPricingInput,
  CabinPricingProfile,
} from "@/lib/types";
import { usePortalCurrency } from "@/lib/portal-currency";
import { cn, currencyParts, formatNumber } from "@/lib/utils";

/**
 * The factory's cabin price book.
 *
 * The platform owns the catalog; every factory prices the same standard options,
 * which is what lets the platform compare factories and offer the order. This
 * page edits two things with one save bar: base rates & size range
 * (PUT /cabin/manufacturer/pricing) and per-option prices
 * (PUT /cabin/manufacturer/price-book).
 */

type Catalog = Messages["cabin"]["catalog"];
type Locale = "ar" | "en";

/* ───────────────────────────── base rates model ───────────────────────────── */

const BASE_FIELDS = [
  "basePrice",
  "pricePerCubicMeter",
  "pricePerExtraDoor",
  "minWidthMm",
  "maxWidthMm",
  "minDepthMm",
  "maxDepthMm",
  "minHeightMm",
  "maxHeightMm",
  "leadTimeDays",
  "maxOpenOrders",
] as const;
type BaseField = (typeof BASE_FIELDS)[number];

interface BaseDraft {
  values: Record<BaseField, string>;
  isActive: boolean;
}

/** Minimum allowed value per field: prices/lead time may be 0, sizes and capacity start at 1. */
const FIELD_MIN: Record<BaseField, 0 | 1> = {
  basePrice: 0,
  pricePerCubicMeter: 0,
  pricePerExtraDoor: 0,
  minWidthMm: 1,
  maxWidthMm: 1,
  minDepthMm: 1,
  maxDepthMm: 1,
  minHeightMm: 1,
  maxHeightMm: 1,
  leadTimeDays: 0,
  maxOpenOrders: 1,
};

/** Starting point for a factory that has never saved its base rates. */
const NEW_PROFILE_DEFAULTS: Record<BaseField, string> = {
  basePrice: "",
  pricePerCubicMeter: "",
  pricePerExtraDoor: "",
  minWidthMm: "800",
  maxWidthMm: "2500",
  minDepthMm: "800",
  maxDepthMm: "3000",
  minHeightMm: "2000",
  maxHeightMm: "3000",
  leadTimeDays: "14",
  maxOpenOrders: "10",
};

function baseDraftFrom(profile: CabinPricingProfile | null): BaseDraft {
  if (!profile) return { values: { ...NEW_PROFILE_DEFAULTS }, isActive: true };
  const values = {} as Record<BaseField, string>;
  for (const field of BASE_FIELDS) {
    const v = profile[field];
    values[field] = v === null || v === undefined ? "" : String(Math.round(Number(v)));
  }
  return { values, isActive: profile.isActive !== false };
}

function validateBase(draft: BaseDraft, v: Catalog["validation"]): Partial<Record<BaseField, string>> {
  const errors: Partial<Record<BaseField, string>> = {};
  for (const field of BASE_FIELDS) {
    const raw = draft.values[field].trim();
    if (raw === "") {
      errors[field] = v.required;
      continue;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || !Number.isInteger(n)) errors[field] = v.wholeNumber;
    else if (n < FIELD_MIN[field]) errors[field] = FIELD_MIN[field] === 1 ? v.atLeastOne : v.nonNegative;
  }
  const pairs: Array<[BaseField, BaseField, string]> = [
    ["minWidthMm", "maxWidthMm", v.minWidthAboveMax],
    ["minDepthMm", "maxDepthMm", v.minDepthAboveMax],
    ["minHeightMm", "maxHeightMm", v.minHeightAboveMax],
  ];
  for (const [min, max, message] of pairs) {
    if (errors[min] || errors[max]) continue;
    if (Number(draft.values[min]) > Number(draft.values[max])) errors[min] = message;
  }
  return errors;
}

/* ───────────────────────────── price book model ───────────────────────────── */

interface RowDraft {
  isOffered: boolean;
  price: string;
  extraDays: string;
}

function bookDraftFrom(book: CabinPriceBook | null): Record<string, RowDraft> {
  const draft: Record<string, RowDraft> = {};
  for (const group of book?.groups ?? []) {
    for (const option of group.options) {
      draft[option.optionId] = {
        isOffered: option.isOffered,
        price: option.price === null ? "" : String(Math.round(option.price)),
        extraDays: String(option.leadTimeDaysDelta ?? 0),
      };
    }
  }
  return draft;
}

interface RowErrors {
  price?: string;
  extraDays?: string;
}

function validateRow(row: RowDraft, v: Catalog["validation"]): RowErrors {
  const errors: RowErrors = {};
  if (row.isOffered) {
    const raw = row.price.trim();
    const n = Number(raw);
    // Never save a blank offered option as 0 — it would win every comparison for free.
    if (raw === "" || !Number.isFinite(n) || n <= 0) errors.price = v.pricePositive;
    else if (!Number.isInteger(n)) errors.price = v.wholeNumber;
  }
  const days = row.extraDays.trim();
  if (days !== "") {
    const n = Number(days);
    if (!Number.isFinite(n) || !Number.isInteger(n)) errors.extraDays = v.wholeNumber;
    else if (n < 0) errors.extraDays = v.nonNegative;
  }
  return errors;
}

function rowChanged(a: RowDraft | undefined, b: RowDraft | undefined): boolean {
  if (!a || !b) return false;
  if (a.isOffered !== b.isOffered) return true;
  if ((Number(a.extraDays) || 0) !== (Number(b.extraDays) || 0)) return true;
  // An unoffered option's price field is not saved as offered, so only compare
  // price while it is offered.
  return a.isOffered && a.price.trim() !== b.price.trim();
}

function isRowPriced(row: RowDraft | undefined): boolean {
  if (!row?.isOffered) return false;
  const n = Number(row.price);
  return row.price.trim() !== "" && Number.isFinite(n) && n > 0;
}

/* ───────────────────────────── page ───────────────────────────── */

export default function CabinPriceBookPage() {
  return (
    <RoleGate allow={["CABIN_MANUFACTURER"]}>
      <PriceBookInner />
    </RoleGate>
  );
}

function PriceBookInner() {
  const { t, locale } = useI18n();
  const c = t.cabin.catalog;

  // Base rates
  const [profile, setProfile] = React.useState<CabinPricingProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = React.useState(false);
  const [profileError, setProfileError] = React.useState<unknown>(null);
  const [baseDraft, setBaseDraft] = React.useState<BaseDraft>(() => baseDraftFrom(null));

  // Price book
  const [book, setBook] = React.useState<CabinPriceBook | null>(null);
  const [bookError, setBookError] = React.useState<unknown>(null);
  const [bookDraft, setBookDraft] = React.useState<Record<string, RowDraft>>({});

  const [saving, setSaving] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);

  const loadProfile = React.useCallback(async () => {
    setProfileError(null);
    try {
      const data = await apiClient.getCabinPricing();
      setProfile(data);
      setBaseDraft(baseDraftFrom(data));
      setProfileLoaded(true);
    } catch (err) {
      setProfileError(err);
    }
  }, []);

  const loadBook = React.useCallback(async () => {
    setBookError(null);
    try {
      const data = await apiClient.getCabinPriceBook();
      const safe = { groups: Array.isArray(data?.groups) ? data.groups : [] };
      setBook(safe);
      setBookDraft(bookDraftFrom(safe));
    } catch (err) {
      setBookError(err);
    }
  }, []);

  React.useEffect(() => {
    void loadProfile();
    void loadBook();
  }, [loadProfile, loadBook]);

  /* ── derived state ── */

  const baseInitial = React.useMemo(() => baseDraftFrom(profile), [profile]);
  const bookInitial = React.useMemo(() => bookDraftFrom(book), [book]);

  const changedBaseFields = profileLoaded
    ? BASE_FIELDS.filter((f) => baseDraft.values[f].trim() !== baseInitial.values[f].trim()).length +
      (baseDraft.isActive !== baseInitial.isActive ? 1 : 0)
    : 0;
  const baseNeedsFirstSave = profileLoaded && profile === null;

  const changedRows = React.useMemo(
    () => Object.keys(bookDraft).filter((id) => rowChanged(bookDraft[id], bookInitial[id])),
    [bookDraft, bookInitial]
  );

  const dirtyCount = changedBaseFields + changedRows.length;
  const dirty = dirtyCount > 0 || (baseNeedsFirstSave && changedBaseFields > 0);

  const baseErrors = React.useMemo(() => validateBase(baseDraft, c.validation), [baseDraft, c.validation]);
  const rowErrors = React.useMemo(() => {
    const out: Record<string, RowErrors> = {};
    for (const [id, row] of Object.entries(bookDraft)) out[id] = validateRow(row, c.validation);
    return out;
  }, [bookDraft, c.validation]);

  // Warn before leaving with unsaved edits.
  React.useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = c.saveBar.leaveWarning;
      return c.saveBar.leaveWarning;
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, c.saveBar.leaveWarning]);

  /* ── actions ── */

  const discard = () => {
    setBaseDraft(baseInitial);
    setBookDraft(bookInitial);
    setSubmitted(false);
  };

  const save = async () => {
    setSubmitted(true);
    const saveBase = profileLoaded && (changedBaseFields > 0 || baseNeedsFirstSave);
    const baseInvalid = saveBase && Object.keys(baseErrors).length > 0;
    const bookInvalid = changedRows.some((id) => rowErrors[id]?.price || rowErrors[id]?.extraDays);
    if (baseInvalid || bookInvalid) {
      toast.error(c.validation.fixErrors);
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('[data-cabin-form] [aria-invalid="true"]')?.focus();
      });
      return;
    }

    setSaving(true);
    try {
      if (saveBase) {
        const payload: CabinPricingInput = { isActive: baseDraft.isActive };
        for (const field of BASE_FIELDS) payload[field] = Math.round(Number(baseDraft.values[field]));
        const saved = await apiClient.upsertCabinPricing(payload);
        setProfile(saved);
        setBaseDraft(baseDraftFrom(saved));
      }

      if (changedRows.length > 0 && book) {
        const priceById = new Map(book.groups.flatMap((g) => g.options.map((o) => [o.optionId, o.price] as const)));
        const rows: CabinOptionPriceInput[] = changedRows.map((id) => {
          const row = bookDraft[id];
          const extra = Number(row.extraDays) || 0;
          if (row.isOffered) {
            return { optionId: id, price: Math.round(Number(row.price)), isOffered: true, leadTimeDaysDelta: extra };
          }
          // Switching off keeps the last saved price; it is ignored while not offered.
          return { optionId: id, price: Math.max(0, priceById.get(id) ?? 0), isOffered: false, leadTimeDaysDelta: extra };
        });
        await apiClient.saveCabinPrices(rows);
        const fresh = await apiClient.getCabinPriceBook();
        const safe = { groups: Array.isArray(fresh?.groups) ? fresh.groups : [] };
        setBook(safe);
        setBookDraft(bookDraftFrom(safe));
      }

      setSubmitted(false);
      toast.success(c.saveBar.saved);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  /* ── render ── */

  if (!profileLoaded && !profileError && !book && !bookError) {
    return <LoadingState variant="page" count={3} />;
  }

  const showSaveBar = dirty || saving || baseNeedsFirstSave;

  return (
    <div className="flex flex-col gap-6" data-cabin-form>
      <PageHeader className="mb-0 md:mb-0" title={c.title} description={c.description} />

      <OfferRules
        active={profileLoaded ? Boolean(profile && profile.isActive !== false) : null}
        options={
          book
            ? book.groups.some((g) => g.options.length > 0) &&
              book.groups.every((g) => g.options.every((o) => isRowPriced(bookInitial[o.optionId])))
            : null
        }
      />

      <BaseSection
        loaded={profileLoaded}
        error={profileError}
        onRetry={() => void loadProfile()}
        isNew={baseNeedsFirstSave}
        draft={baseDraft}
        initial={baseInitial}
        errors={baseErrors}
        showAllErrors={submitted}
        disabled={saving}
        onChange={setBaseDraft}
      />

      {bookError ? (
        <Section title={c.book.title} icon={<Boxes />}>
          <ErrorState compact description={c.loadError} onRetry={() => void loadBook()} />
        </Section>
      ) : !book ? (
        <LoadingState variant="list" count={4} />
      ) : book.groups.length === 0 ? (
        <Section title={c.book.title} icon={<Boxes />}>
          <EmptyState compact icon={<Boxes />} title={c.book.empty} />
        </Section>
      ) : (
        <>
          <Completeness groups={book.groups} draft={bookDraft} locale={locale} />
          <div className="flex flex-col gap-4">
            {book.groups.map((group) => (
              <GroupSection
                key={group.groupId}
                group={group}
                draft={bookDraft}
                initial={bookInitial}
                errors={rowErrors}
                showAllErrors={submitted}
                disabled={saving}
                onChange={(optionId, patch) =>
                  setBookDraft((d) => ({ ...d, [optionId]: { ...d[optionId], ...patch } }))
                }
              />
            ))}
          </div>
        </>
      )}

      {showSaveBar ? (
        <div
          role="region"
          aria-label={c.saveBar.unsaved}
          className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/85 sm:mx-0 sm:rounded-md sm:border"
        >
          <p className="text-sm font-medium text-foreground" aria-live="polite">
            {dirtyCount > 0
              ? interpolate(c.saveBar.unsavedCount, { count: formatNumber(dirtyCount, locale) })
              : baseNeedsFirstSave
                ? c.base.notSetYet
                : c.saveBar.unsaved}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {dirtyCount > 0 ? (
              <Button variant="ghost" onClick={discard} disabled={saving}>
                <Undo2 aria-hidden="true" />
                {c.saveBar.discard}
              </Button>
            ) : null}
            <Button variant="electric" onClick={() => void save()} disabled={saving || (!dirty && !baseNeedsFirstSave)}>
              {saving ? <ButtonLoading /> : <Save aria-hidden="true" />}
              {saving ? c.saveBar.saving : c.saveBar.save}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ───────────────────────────── pieces ───────────────────────────── */

/** true = met, false = not met yet, null = can't be told from this page (depends on each request / the account). */
type RuleState = boolean | null;

function OfferRules({ active, options }: { active: RuleState; options: RuleState }) {
  const { t } = useI18n();
  const c = t.cabin.catalog;
  const rules: { text: string; state: RuleState }[] = [
    { text: c.rules.active, state: active },
    { text: c.rules.size, state: null },
    { text: c.rules.capacity, state: null },
    { text: c.rules.options, state: options },
    { text: c.rules.account, state: null },
  ];
  return (
    <Section title={c.howOffersWork} icon={<Info />}>
      <ul className="grid gap-2 text-sm text-foreground/90 sm:grid-cols-2">
        {rules.map((rule) => (
          <li key={rule.text} className="flex items-start gap-2">
            {rule.state === true ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-label={c.ruleMet} />
            ) : rule.state === false ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-label={c.ruleUnmet} />
            ) : (
              <span className="mt-2 ms-1.5 me-0.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" aria-hidden="true" />
            )}
            <span>{rule.text}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Switch({
  checked,
  onChange,
  label,
  disabled,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50",
        checked ? "bg-primary" : "bg-border-strong"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-block size-5 rounded-full bg-card shadow-sm transition-transform",
          checked ? "ltr:translate-x-5 rtl:-translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}

function NumberField({
  id,
  label,
  unit,
  value,
  onChange,
  error,
  hint,
  disabled,
  min,
}: {
  id: string;
  label: string;
  unit?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
  min: number;
}) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          step={1}
          min={min}
          dir="ltr"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={cn("numeric", unit && "pe-16")}
        />
        {unit ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
            {unit}
          </span>
        ) : null}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function BaseSection({
  loaded,
  error,
  onRetry,
  isNew,
  draft,
  initial,
  errors,
  showAllErrors,
  disabled,
  onChange,
}: {
  loaded: boolean;
  error: unknown;
  onRetry: () => void;
  isNew: boolean;
  draft: BaseDraft;
  initial: BaseDraft;
  errors: Partial<Record<BaseField, string>>;
  showAllErrors: boolean;
  disabled: boolean;
  onChange: React.Dispatch<React.SetStateAction<BaseDraft>>;
}) {
  const { t, locale } = useI18n();
  const currency = usePortalCurrency();
  const cur = currencyParts(0, locale, currency).currency;
  const c = t.cabin.catalog;
  const b = c.base;
  const u = t.cabin.units;

  if (error) {
    return (
      <Section title={b.title} icon={<Ruler />}>
        <ErrorState compact description={c.baseLoadError} onRetry={onRetry} />
      </Section>
    );
  }
  if (!loaded) return <LoadingState variant="cards" count={3} />;

  const set = (field: BaseField) => (value: string) =>
    onChange((d) => ({ ...d, values: { ...d.values, [field]: value } }));

  // Show a field's error once it was edited, or after a save attempt.
  const errorFor = (field: BaseField) =>
    showAllErrors || draft.values[field] !== initial.values[field] ? errors[field] : undefined;

  const field = (name: BaseField, label: string, unit: string, hint?: string) => (
    <NumberField
      id={`cabin-base-${name}`}
      label={label}
      unit={unit}
      value={draft.values[name]}
      onChange={set(name)}
      error={errorFor(name)}
      hint={hint}
      disabled={disabled}
      min={FIELD_MIN[name]}
    />
  );

  return (
    <Section title={b.title} description={b.description} icon={<Ruler />} contentClassName="flex flex-col gap-6">
      {isNew ? (
        <p role="status" className="flex items-start gap-2 rounded border border-warning/30 bg-warning-soft p-3 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          {b.notSetYet}
        </p>
      ) : null}

      <div className="flex items-start justify-between gap-4 rounded border border-border bg-surface p-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <label htmlFor="cabin-base-active" className="text-sm font-medium text-foreground">
            {b.acceptingOffers}
          </label>
          <p className="text-xs leading-relaxed text-muted-foreground">{b.acceptingOffersHint}</p>
        </div>
        <Switch
          id="cabin-base-active"
          checked={draft.isActive}
          onChange={(isActive) => onChange((d) => ({ ...d, isActive }))}
          label={b.acceptingOffers}
          disabled={disabled}
        />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-semibold text-foreground">{b.prices}</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          {field("basePrice", b.basePrice, cur)}
          {field("pricePerCubicMeter", b.pricePerCubicMeter, `${cur} / ${u.m3}`)}
          {field("pricePerExtraDoor", b.pricePerExtraDoor, cur)}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-semibold text-foreground">{b.sizes}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("minWidthMm", b.minWidth, u.mm)}
          {field("maxWidthMm", b.maxWidth, u.mm)}
          {field("minDepthMm", b.minDepth, u.mm)}
          {field("maxDepthMm", b.maxDepth, u.mm)}
          {field("minHeightMm", b.minHeight, u.mm)}
          {field("maxHeightMm", b.maxHeight, u.mm)}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-semibold text-foreground">{b.capacity}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("leadTimeDays", b.leadTimeDays, u.days)}
          {field("maxOpenOrders", b.maxOpenOrders, "", b.maxOpenOrdersHint)}
        </div>
      </fieldset>
    </Section>
  );
}

function groupName(group: Pick<CabinPriceBookGroup, "name" | "nameAr">, locale: Locale) {
  return locale === "ar" && group.nameAr ? group.nameAr : group.name;
}

function Completeness({
  groups,
  draft,
  locale,
}: {
  groups: CabinPriceBookGroup[];
  draft: Record<string, RowDraft>;
  locale: Locale;
}) {
  const { t } = useI18n();
  const c = t.cabin.catalog.book;

  const total = groups.reduce((sum, g) => sum + g.options.length, 0);
  const priced = groups.reduce((sum, g) => sum + g.options.filter((o) => isRowPriced(draft[o.optionId])).length, 0);
  const pct = total ? Math.round((priced / total) * 100) : 0;
  const requiredGaps = groups.filter(
    (g) => g.isRequired && g.options.length > 0 && !g.options.some((o) => isRowPriced(draft[o.optionId]))
  );
  const n = (v: number) => formatNumber(v, locale);

  return (
    <Section contentClassName="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-semibold text-foreground">
          {interpolate(c.progress, { priced: n(priced), total: n(total) })}
        </p>
        <span className="numeric text-sm font-medium text-muted-foreground">
          {formatNumber(pct / 100, locale, { style: "percent", maximumFractionDigits: 0 })}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={c.progressLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none",
            requiredGaps.length ? "bg-warning" : "bg-primary"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      {requiredGaps.length > 0 ? (
        <p role="alert" className="flex items-start gap-2 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span>
            {interpolate(c.requiredGapWarning, {
              groups: requiredGaps.map((g) => groupName(g, locale)).join(locale === "ar" ? "، " : ", "),
            })}
          </span>
        </p>
      ) : priced < total ? (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{c.incompleteWarning}</span>
        </p>
      ) : (
        <p className="flex items-start gap-2 text-sm text-success">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{c.complete}</span>
        </p>
      )}
    </Section>
  );
}

/** Deterministic placeholder swatch so an option without a photo still reads as itself. */
function swatchHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

function GroupSection({
  group,
  draft,
  initial,
  errors,
  showAllErrors,
  disabled,
  onChange,
}: {
  group: CabinPriceBookGroup;
  draft: Record<string, RowDraft>;
  initial: Record<string, RowDraft>;
  errors: Record<string, RowErrors>;
  showAllErrors: boolean;
  disabled: boolean;
  onChange: (optionId: string, patch: Partial<RowDraft>) => void;
}) {
  const { t, locale } = useI18n();
  const currency = usePortalCurrency();
  const cur = currencyParts(0, locale, currency).currency;
  const c = t.cabin.catalog;
  const unitText = c.units[group.pricingBasis];
  const unit = unitText ? interpolate(unitText, { cur }) : cur;
  const hint = c.unitHints[group.pricingBasis];
  const priced = group.options.filter((o) => isRowPriced(draft[o.optionId])).length;
  const n = (v: number) => formatNumber(v, locale);

  return (
    <Section
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          {groupName(group, locale)}
          {group.isRequired ? (
            <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
              {c.book.required}
            </span>
          ) : null}
        </span>
      }
      description={hint}
      icon={<Boxes />}
      actions={
        <span
          className={cn(
            "numeric rounded-full px-2.5 py-0.5 text-xs font-semibold",
            priced === group.options.length ? "bg-success-soft text-success" : "bg-warning-soft text-warning"
          )}
        >
          {interpolate(c.book.groupProgress, { priced: n(priced), total: n(group.options.length) })}
        </span>
      }
      flush
    >
      <ul className="divide-y divide-border">
        {group.options.map((option) => {
          const row = draft[option.optionId];
          if (!row) return null;
          const name = locale === "ar" && option.nameAr ? option.nameAr : option.name;
          const rowDirty = rowChanged(row, initial[option.optionId]);
          const rowError = showAllErrors || rowDirty ? errors[option.optionId] : undefined;
          const priceId = `cabin-price-${option.optionId}`;
          const daysId = `cabin-days-${option.optionId}`;
          const status = !row.isOffered ? c.book.notOffered : isRowPriced(row) ? null : c.book.needsPrice;

          return (
            <li
              key={option.optionId}
              className={cn("flex flex-col gap-3 px-4 py-3 sm:px-5 lg:flex-row lg:items-start lg:gap-4", rowDirty && "bg-accent/30")}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="size-10 shrink-0 rounded border border-border bg-cover bg-center"
                  style={
                    option.image
                      ? { backgroundImage: `url(${JSON.stringify(option.image)})` }
                      : { backgroundColor: `hsl(${swatchHue(option.name)} 20% 60%)` }
                  }
                />
                <div className="flex min-w-0 flex-col">
                  <span className="break-words text-sm font-medium text-foreground">{name}</span>
                  {status ? (
                    <span className={cn("text-xs", row.isOffered ? "text-warning" : "text-muted-foreground")}>{status}</span>
                  ) : null}
                </div>
                <div className="ms-auto flex items-center gap-2 lg:hidden">
                  <span className="text-xs text-muted-foreground">{c.book.offered}</span>
                  <Switch
                    checked={row.isOffered}
                    onChange={(isOffered) => onChange(option.optionId, { isOffered })}
                    label={`${c.book.offered}: ${name}`}
                    disabled={disabled}
                  />
                </div>
              </div>

              <div className="hidden items-center gap-2 pt-2 lg:flex">
                <span className="text-xs text-muted-foreground">{c.book.offered}</span>
                <Switch
                  checked={row.isOffered}
                  onChange={(isOffered) => onChange(option.optionId, { isOffered })}
                  label={`${c.book.offered}: ${name}`}
                  disabled={disabled}
                />
              </div>

              {row.isOffered ? (
                <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-[minmax(0,1fr)_8rem] lg:w-[22rem]">
                  <div className="flex min-w-0 flex-col gap-1">
                    <label htmlFor={priceId} className="sr-only">
                      {interpolate(c.book.priceFor, { name })}
                    </label>
                    <div className="relative">
                      <Input
                        id={priceId}
                        type="number"
                        inputMode="numeric"
                        step={1}
                        min={1}
                        dir="ltr"
                        placeholder={c.book.price}
                        value={row.price}
                        disabled={disabled}
                        onChange={(e) => onChange(option.optionId, { price: e.target.value })}
                        aria-invalid={Boolean(rowError?.price)}
                        aria-describedby={rowError?.price ? `${priceId}-error` : undefined}
                        className="numeric pe-28"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                        {unit}
                      </span>
                    </div>
                    {rowError?.price ? (
                      <p id={`${priceId}-error`} className="text-xs font-medium text-destructive">
                        {rowError.price}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <label htmlFor={daysId} className="sr-only">
                      {interpolate(c.book.extraDaysFor, { name })}
                    </label>
                    <div className="relative">
                      <Input
                        id={daysId}
                        type="number"
                        inputMode="numeric"
                        step={1}
                        min={0}
                        dir="ltr"
                        title={c.book.extraDays}
                        placeholder="0"
                        value={row.extraDays}
                        disabled={disabled}
                        onChange={(e) => onChange(option.optionId, { extraDays: e.target.value })}
                        aria-invalid={Boolean(rowError?.extraDays)}
                        aria-describedby={rowError?.extraDays ? `${daysId}-error` : `${daysId}-hint`}
                        className="numeric pe-12"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                        +{t.cabin.units.days}
                      </span>
                    </div>
                    {rowError?.extraDays ? (
                      <p id={`${daysId}-error`} className="text-xs font-medium text-destructive">
                        {rowError.extraDays}
                      </p>
                    ) : (
                      <p id={`${daysId}-hint`} className="text-[11px] text-muted-foreground">
                        {c.book.extraDays}
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
