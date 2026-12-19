"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  Building2,
  ImageUp,
  Info,
  Lock,
  MapPin,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserRound,
  Bell,
} from "lucide-react";

import { useLoad, type LoadState } from "@/components/dashboard/use-load";
import { ErrorState, PageHeader, Section, SegmentedControl } from "@/components/portal";
import { CoverageCard } from "@/components/settings/CoverageCard";
import { OpeningHoursCard } from "@/components/settings/OpeningHoursCard";
import { WhatsAppNotificationsCard } from "@/components/settings/WhatsAppNotificationsCard";
import { SaveAllProvider, useSaveAllSection } from "@/components/settings/SaveAllBar";
import { MobilePhoneCard } from "@/components/settings/MobilePhoneCard";
import { DeleteAccountCard } from "@/components/settings/DeleteAccountCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { resolveAssetUrl } from "@/lib/asset-url";
import { interpolate, isLocale, useI18n } from "@/lib/i18n";
import { useManagedMarket } from "@/lib/use-managed-market";
import { useAuthStore } from "@/lib/store/auth.store";
import { useNotificationsStore } from "@/lib/store/notifications.store";
import { canUsePortal } from "@/lib/portal-access";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

// ── Data ────────────────────────────────────────────────────────────────

interface SettingsProfile {
  companyName?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  commercialRecord?: string | null;
  taxId?: string | null;
  address?: string | null;
  city?: string | null;
  governorate?: string | null;
  phone?: string | null;
  logo?: string | null;
  pickupSectionId?: string | null;
  user?: { name?: string | null; email?: string | null; phone?: string | null } | null;
}

interface PickupSection {
  id: string;
  name: string;
  nameAr?: string | null;
}

const loadProfile = () => apiClient.getMyTraderProfile() as Promise<SettingsProfile>;
// One geography (docs/GEOGRAPHY.md): governorates and pickup zones come from the geo API.
const loadSections = async () => {
  const data = await apiClient.getDeliveryZones("EG").catch(() => apiClient.getSections());
  return (Array.isArray(data) ? data : []) as PickupSection[];
};

/** Mirrors backend/src/upload (UploadService): 5 MB, raster images only. */
const LOGO_MAX_BYTES = 5 * 1024 * 1024;
const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const NO_PICKUP = "__none__";
const PHONE_PATTERN = /^\+?[0-9\s-]{10,15}$/;

// ── Small building blocks ───────────────────────────────────────────────

function Field({
  id,
  label,
  error,
  hint,
  required,
  className,
  children,
}: {
  id: string;
  label: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        ) : null}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-[13px] font-medium text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] leading-relaxed text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: unknown, hint?: unknown) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

function FormAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

function PreferenceRow({
  title,
  hint,
  control,
}: {
  title: React.ReactNode;
  hint: React.ReactNode;
  control: React.ReactNode;
}) {
  return (
    <div className="flex min-h-16 flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[15px] font-medium text-foreground">{title}</span>
        <span className="text-[13px] leading-relaxed text-text-muted">{hint}</span>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

function ProfileGate({
  profile,
  children,
}: {
  profile: LoadState<SettingsProfile>;
  children: (data: SettingsProfile) => React.ReactNode;
}) {
  if (profile.error) return <ErrorState error={profile.error} onRetry={profile.reload} />;
  if (profile.loading || !profile.data) return <SettingsSkeleton />;
  return <>{children(profile.data)}</>;
}

/** Shaped like a settings section (header, two rows of fields, save row). */
function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      {[0, 1].map((i) => (
        <div key={i} className="overflow-hidden rounded-lg bg-card shadow-1">
          <div className="flex flex-col gap-2 border-b border-divider px-4 py-4 sm:px-5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-64" />
          </div>
          <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-2">
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="flex flex-col gap-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-12 w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Company tab: three sections, each with its own save ─────────────────

/** PATCH /traders/me with only the fields the user changed in one section. */
function dirtyPayload<T extends Record<string, string>>(values: T, dirty: Partial<Record<keyof T, unknown>>) {
  const payload: Record<string, string | null> = {};
  (Object.keys(values) as Array<keyof T>).forEach((key) => {
    if (dirty[key]) payload[key as string] = values[key].trim();
  });
  return payload;
}

function SaveRow({ busy, label, error }: { busy: boolean; label: string; error?: string | null }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-3 border-t border-divider pt-4">
      {error ? <FormAlert message={error} /> : null}
      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto">
          {busy ? <ButtonLoading /> : null}
          {busy ? t.common.saving : label}
        </Button>
      </div>
    </div>
  );
}

function StoreProfileForm({ profile }: { profile: SettingsProfile }) {
  const { t } = useI18n();
  const managed = useManagedMarket();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputId = useId();

  // Logo: the stored value is only sent back when the user actually changed it
  // (new file or removal). Re-sending the resolved absolute URL used to
  // overwrite the stored relative path.
  const [storedLogo, setStoredLogo] = useState<string | null>(profile.logo ?? null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);

  useEffect(() => {
    if (!logoFile) return;
    const url = URL.createObjectURL(logoFile);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  const schema = useMemo(
    () =>
      z.object({
        phone: z.string().trim().regex(PHONE_PATTERN, t.validation.invalidPhone),
        description: z.string(),
        descriptionAr: z.string(),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      phone: profile.user?.phone || profile.phone || "",
      description: profile.description ?? "",
      descriptionAr: profile.descriptionAr ?? "",
    },
  });
  const { errors, isSubmitting, dirtyFields } = form.formState;
  const [formError, setFormError] = useState<string | null>(null);

  const previewUrl = logoFile ? filePreview : logoRemoved ? null : resolveAssetUrl(storedLogo);

  // A logo whose file is missing (deleted upload, bad URL) used to render its
  // alt text raw, spilling the company name out of the 80px tile. Once the
  // image fails we fall back to the same neutral placeholder an account with
  // no logo gets.
  const [logoBroken, setLogoBroken] = useState(false);
  useEffect(() => {
    setLogoBroken(false);
  }, [previewUrl]);
  const showLogo = Boolean(previewUrl) && !logoBroken;

  const pickLogo = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      setLogoError(t.settings.logoInvalidType);
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      setLogoError(t.settings.logoTooLarge);
      return;
    }
    setLogoError(null);
    setLogoRemoved(false);
    setLogoFile(file);
  };

  const removeLogo = () => {
    setLogoError(null);
    setLogoFile(null);
    setFilePreview(null);
    setLogoRemoved(Boolean(storedLogo));
  };

  const onSubmit = async (values: Values) => {
    setFormError(null);
    const payload = dirtyPayload(values, dirtyFields);

    if (logoFile) {
      try {
        const result = await apiClient.uploadImage(logoFile);
        const url = typeof result === "string" ? result : result?.url;
        if (!url) throw new Error("upload returned no url");
        payload.logo = url;
      } catch (err) {
        setLogoError(getErrorMessage(err, t, t.settings.logoUploadFailed));
        return;
      }
    } else if (logoRemoved) {
      // UpdateTraderDto.logo is optional; null clears it (the service writes
      // any value that is not undefined).
      payload.logo = null;
    }

    if (Object.keys(payload).length === 0) {
      toast(t.settings.noChanges);
      return;
    }

    try {
      const updated = (await apiClient.patch("/traders/me", payload)) as SettingsProfile | undefined;
      const nextLogo = updated && "logo" in updated ? (updated.logo ?? null) : payload.logo !== undefined ? payload.logo : storedLogo;
      setStoredLogo(nextLogo);
      setLogoFile(null);
      setFilePreview(null);
      setLogoRemoved(false);
      form.reset(values);
      toast.success(t.settings.companyUpdated);
    } catch (err) {
      setFormError(getErrorMessage(err, t));
    }
  };

  useSaveAllSection("profile", Object.keys(dirtyFields).length > 0 || Boolean(logoFile) || logoRemoved, () => form.handleSubmit(onSubmit)());

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Section collapsible title={t.settings.companyTitle} description={managed ? t.settings.companyInfoDescriptionManaged : t.settings.companyInfoDescription} icon={<Building2 />}>
        <div className="flex flex-col gap-6">
          {/* Logo */}
          <div className="flex flex-col gap-2">
            <Label htmlFor={logoInputId}>{t.settings.logo}</Label>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-well">
                {showLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- blob: previews and API-hosted uploads
                  <img
                    src={previewUrl ?? ""}
                    alt={interpolate(t.settings.logoAlt, { name: profile.companyName || "" })}
                    onError={() => setLogoBroken(true)}
                    className="size-full overflow-hidden break-all object-contain text-xs leading-tight text-text-muted"
                  />
                ) : (
                  <Building2 className="size-7 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={fileInputRef}
                    id={logoInputId}
                    type="file"
                    accept={LOGO_TYPES.join(",")}
                    className="sr-only"
                    onChange={pickLogo}
                    aria-describedby={`${logoInputId}-hint`}
                  />
                  <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                    <ImageUp aria-hidden="true" />
                    {previewUrl ? t.settings.logoChange : t.settings.logoUpload}
                  </Button>
                  {logoRemoved ? (
                    <Button type="button" variant="ghost" onClick={() => setLogoRemoved(false)}>
                      <RotateCcw aria-hidden="true" />
                      {t.settings.logoUndo}
                    </Button>
                  ) : previewUrl ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                      onClick={removeLogo}
                    >
                      <Trash2 aria-hidden="true" />
                      {t.settings.logoRemove}
                    </Button>
                  ) : null}
                </div>
                <p id={`${logoInputId}-hint`} className="text-[13px] text-text-muted">
                  {logoRemoved
                    ? t.settings.logoWillBeRemoved
                    : logoFile
                      ? t.settings.logoWillBeUploaded
                      : t.settings.logoHint}
                </p>
                {logoError ? (
                  <p role="alert" className="text-[13px] font-medium text-destructive">
                    {logoError}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field id="phone" label={t.settings.phone} required error={errors.phone?.message}>
              <Input
                id="phone"
                type="tel"
                dir="ltr"
                autoComplete="tel"
                className="h-12 text-start tabular-nums"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={describedBy("phone", errors.phone)}
                {...form.register("phone")}
              />
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field id="descriptionAr" label={t.settings.descriptionAr}>
              <Textarea
                id="descriptionAr"
                dir="rtl"
                rows={4}
                placeholder={t.settings.descriptionPlaceholder}
                {...form.register("descriptionAr")}
              />
            </Field>
            <Field id="description" label={t.settings.descriptionEn}>
              <Textarea
                id="description"
                dir="ltr"
                rows={4}
                placeholder={t.settings.descriptionPlaceholder}
                {...form.register("description")}
              />
            </Field>
          </div>

          <SaveRow busy={isSubmitting} label={t.settings.split.saveProfile} error={formError} />
        </div>
      </Section>
    </form>
  );
}

function LegalForm({ profile }: { profile: SettingsProfile }) {
  const { t } = useI18n();
  const schema = useMemo(
    () =>
      z.object({
        companyName: z.string().trim().min(2, interpolate(t.validation.minLength, { min: 2 })),
        commercialRecord: z.string(),
        taxId: z.string(),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      companyName: profile.companyName ?? "",
      commercialRecord: profile.commercialRecord ?? "",
      taxId: profile.taxId ?? "",
    },
  });
  const { errors, isSubmitting, dirtyFields } = form.formState;
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async (values: Values) => {
    setFormError(null);
    const payload = dirtyPayload(values, dirtyFields);
    if (Object.keys(payload).length === 0) {
      toast(t.settings.noChanges);
      return;
    }
    try {
      await apiClient.patch("/traders/me", payload);
      form.reset(values);
      toast.success(t.settings.split.legalUpdated);
    } catch (err) {
      setFormError(getErrorMessage(err, t));
    }
  };

  useSaveAllSection("legal", Object.keys(dirtyFields).length > 0, () => form.handleSubmit(onSubmit)());

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Section collapsible title={t.settings.legalTitle} description={t.settings.legalNote} icon={<Info />}>
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 md:grid-cols-3">
            <Field id="companyName" label={t.settings.companyName} required error={errors.companyName?.message}>
              <Input
                id="companyName"
                autoComplete="organization"
                className="h-12"
                aria-invalid={Boolean(errors.companyName)}
                aria-describedby={describedBy("companyName", errors.companyName)}
                {...form.register("companyName")}
              />
            </Field>
            <Field id="commercialRecord" label={t.settings.commercialRecord}>
              <Input id="commercialRecord" dir="ltr" className="h-12 text-start tabular-nums" {...form.register("commercialRecord")} />
            </Field>
            <Field id="taxId" label={t.settings.taxId}>
              <Input id="taxId" dir="ltr" className="h-12 text-start tabular-nums" {...form.register("taxId")} />
            </Field>
          </div>
          <SaveRow busy={isSubmitting} label={t.settings.split.saveLegal} error={formError} />
        </div>
      </Section>
    </form>
  );
}

function AddressForm({ profile }: { profile: SettingsProfile }) {
  const { t, locale } = useI18n();
  const sections = useLoad(loadSections);
  const schema = useMemo(
    () =>
      z.object({
        address: z.string(),
        city: z.string(),
        governorate: z.string(),
        pickupSectionId: z.string(),
      }),
    [],
  );
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      address: profile.address ?? "",
      city: profile.city ?? "",
      governorate: profile.governorate ?? "",
      pickupSectionId: profile.pickupSectionId ?? "",
    },
  });
  const { isSubmitting, dirtyFields } = form.formState;
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async (values: Values) => {
    setFormError(null);
    const payload = dirtyPayload(values, dirtyFields);
    if (Object.keys(payload).length === 0) {
      toast(t.settings.noChanges);
      return;
    }
    try {
      await apiClient.patch("/traders/me", payload);
      form.reset(values);
      toast.success(t.settings.split.addressUpdated);
    } catch (err) {
      setFormError(getErrorMessage(err, t));
    }
  };

  const sectionName = (s: PickupSection) => (locale === "ar" ? s.nameAr || s.name : s.name || s.nameAr || "");
  const pickupValue = form.watch("pickupSectionId") || NO_PICKUP;

  useSaveAllSection("address", Object.keys(dirtyFields).length > 0, () => form.handleSubmit(onSubmit)());

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Section collapsible title={t.settings.addressTitle} icon={<MapPin />}>
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 md:grid-cols-3">
            <Field id="address" label={t.settings.address} className="md:col-span-3">
              <Input id="address" autoComplete="street-address" className="h-12" {...form.register("address")} />
            </Field>
            <Field id="city" label={t.settings.city}>
              <Input id="city" autoComplete="address-level2" className="h-12" {...form.register("city")} />
            </Field>
            <Field id="governorate" label={t.settings.governorate}>
              {(sections.data ?? []).length > 0 ? (
                <select
                  id="governorate"
                  autoComplete="address-level1"
                  className="flex h-12 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:border-action focus-visible:outline-none"
                  {...form.register("governorate")}
                >
                  <option value="">{t.settings.pickupNone}</option>
                  {(() => {
                    const current = form.getValues("governorate");
                    const known = (sections.data ?? []).some((s) => s.nameAr === current || s.name === current);
                    return current && !known ? <option value={current}>{current}</option> : null;
                  })()}
                  {(sections.data ?? []).map((section) => (
                    <option key={section.id} value={section.nameAr || section.name}>
                      {sectionName(section)}
                    </option>
                  ))}
                </select>
              ) : (
                <Input id="governorate" autoComplete="address-level1" className="h-12" {...form.register("governorate")} />
              )}
            </Field>
            <Field
              id="pickupSectionId"
              label={t.settings.pickupLocation}
              hint={sections.error ? undefined : t.settings.pickupHint}
            >
              <Select
                value={pickupValue}
                onValueChange={(value) =>
                  form.setValue("pickupSectionId", value === NO_PICKUP ? "" : value, { shouldDirty: true })
                }
                disabled={sections.loading || Boolean(sections.error)}
              >
                <SelectTrigger
                  id="pickupSectionId"
                  className="h-12 w-full"
                  aria-describedby={sections.error ? undefined : "pickupSectionId-hint"}
                >
                  <SelectValue placeholder={t.settings.pickupNone} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PICKUP}>{t.settings.pickupNone}</SelectItem>
                  {(sections.data ?? []).map((section) => (
                    <SelectItem key={section.id} value={section.id}>
                      {sectionName(section)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {sections.error ? (
                <p className="flex flex-wrap items-center gap-2 text-[13px] text-destructive">
                  {t.settings.pickupLoadFailed}
                  <Button type="button" variant="link" className="h-11 px-0 text-[13px]" onClick={sections.reload}>
                    {t.common.retry}
                  </Button>
                </p>
              ) : null}
            </Field>
          </div>
          <SaveRow busy={isSubmitting} label={t.settings.split.saveAddress} error={formError} />
        </div>
      </Section>
    </form>
  );
}

// ── Account tab ─────────────────────────────────────────────────────────

function AccountForm({ profile }: { profile: SettingsProfile }) {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const [formError, setFormError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(2, interpolate(t.validation.minLength, { min: 2 })),
        email: z.string().trim().email(t.validation.invalidEmail),
        // Only required (and only sent) when the email changes; checked in onSubmit
        // against the saved email.
        currentPassword: z.string(),
      }),
    [t],
  );
  type AccountValues = z.infer<typeof schema>;

  const form = useForm<AccountValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: profile.user?.name ?? user?.name ?? "",
      email: profile.user?.email ?? user?.email ?? "",
      currentPassword: "",
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  // The saved email is the form's default; form.reset() after a save moves it.
  const savedEmail = form.formState.defaultValues?.email ?? "";
  const emailValue = useWatch({ control: form.control, name: "email" });
  const emailChanged = (emailValue ?? "").trim() !== savedEmail;

  const onSubmit = async (values: AccountValues) => {
    setFormError(null);
    if (!isDirty) {
      toast(t.settings.noChanges);
      return;
    }
    // The backend refuses an email change without the current password.
    const changingEmail = values.email !== savedEmail;
    if (changingEmail && !values.currentPassword) {
      form.setError(
        "currentPassword",
        { message: t.errors.currentPasswordRequired },
        { shouldFocus: true },
      );
      return;
    }
    try {
      await apiClient.updateUserProfile({
        name: values.name,
        email: values.email,
        ...(changingEmail ? { currentPassword: values.currentPassword } : {}),
      });
      form.reset({ name: values.name, email: values.email, currentPassword: "" });
      toast.success(t.settings.profileUpdated);
      await checkAuth();
    } catch (err) {
      const message = getErrorMessage(err, t);
      const status = getErrorStatus(err);
      if (status === 409) {
        form.setError("email", { message });
      } else if (
        changingEmail &&
        (message === t.errors.currentPasswordIncorrect || message === t.errors.currentPasswordRequired)
      ) {
        form.setError("currentPassword", { message }, { shouldFocus: true });
      } else {
        setFormError(message);
      }
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Section title={t.settings.accountTitle} description={t.settings.accountDescription} icon={<UserRound />}>
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="name" label={t.settings.name} required error={errors.name?.message}>
              <Input
                id="name"
                autoComplete="name"
                className="h-12"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={describedBy("name", errors.name)}
                {...form.register("name")}
              />
            </Field>
            <Field id="email" label={t.settings.email} required error={errors.email?.message}>
              <Input
                id="email"
                type="email"
                dir="ltr"
                autoComplete="email"
                className="h-12 text-start"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={describedBy("email", errors.email)}
                {...form.register("email")}
              />
            </Field>
            {emailChanged ? (
              <Field
                id="accountCurrentPassword"
                label={t.settings.currentPassword}
                required
                error={errors.currentPassword?.message}
                hint={t.settings.emailPasswordHint}
                className="md:col-span-2 md:max-w-[calc(50%-0.5rem)]"
              >
                <Input
                  id="accountCurrentPassword"
                  type="password"
                  autoComplete="current-password"
                  className="h-12"
                  aria-required="true"
                  aria-invalid={Boolean(errors.currentPassword)}
                  aria-describedby={describedBy("accountCurrentPassword", errors.currentPassword, true)}
                  {...form.register("currentPassword")}
                />
              </Field>
            ) : null}
          </div>
          <SaveRow busy={isSubmitting} label={t.settings.split.saveAccount} error={formError} />
        </div>
      </Section>
    </form>
  );
}

// ── Security tab ────────────────────────────────────────────────────────

function PasswordForm() {
  const { t } = useI18n();
  const [formError, setFormError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z
        .object({
          currentPassword: z.string().min(1, t.validation.required),
          newPassword: z.string().min(10, interpolate(t.validation.passwordMin, { min: 10 })),
          confirmPassword: z.string().min(1, t.validation.required),
        })
        .refine((d) => d.newPassword === d.confirmPassword, {
          message: t.validation.passwordsMismatch,
          path: ["confirmPassword"],
        })
        .refine((d) => d.newPassword !== d.currentPassword, {
          message: t.validation.samePassword,
          path: ["newPassword"],
        }),
    [t],
  );
  type PasswordValues = z.infer<typeof schema>;

  const form = useForm<PasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = async (values: PasswordValues) => {
    setFormError(null);
    try {
      await apiClient.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      form.reset();
      toast.success(t.settings.passwordChanged);
    } catch (err) {
      // A wrong current password is a 401 that does not sign the user out
      // (lib/auth-redirect.ts); show it on the field itself.
      const message = getErrorMessage(err, t);
      if (getErrorStatus(err) === 401 || message === t.errors.currentPasswordIncorrect) {
        form.setError("currentPassword", { message: t.errors.currentPasswordIncorrect }, { shouldFocus: true });
      } else {
        setFormError(message);
      }
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Section title={t.settings.securityTitle} description={t.settings.securityDescription} icon={<Lock />}>
        <div className="flex max-w-xl flex-col gap-4">
          <Field
            id="currentPassword"
            label={t.settings.currentPassword}
            required
            error={errors.currentPassword?.message}
          >
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              className="h-12"
              aria-invalid={Boolean(errors.currentPassword)}
              aria-describedby={describedBy("currentPassword", errors.currentPassword)}
              {...form.register("currentPassword")}
            />
          </Field>
          <Field
            id="newPassword"
            label={t.settings.newPassword}
            required
            error={errors.newPassword?.message}
            hint={t.settings.passwordHint}
          >
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              className="h-12"
              aria-invalid={Boolean(errors.newPassword)}
              aria-describedby={describedBy("newPassword", errors.newPassword, true)}
              {...form.register("newPassword")}
            />
          </Field>
          <Field
            id="confirmPassword"
            label={t.settings.confirmPassword}
            required
            error={errors.confirmPassword?.message}
          >
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              className="h-12"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={describedBy("confirmPassword", errors.confirmPassword)}
              {...form.register("confirmPassword")}
            />
          </Field>
          {formError ? <FormAlert message={formError} /> : null}
          <div className="border-t border-divider pt-4">
            <Button type="submit" size="lg" disabled={isSubmitting} className="w-full sm:w-auto">
              {isSubmitting ? <ButtonLoading /> : <Lock aria-hidden="true" />}
              {t.settings.changePassword}
            </Button>
          </div>
        </div>
      </Section>
    </form>
  );
}

// ── Preferences tab ─────────────────────────────────────────────────────

function Preferences() {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const userId = useAuthStore((s) => s.user?.id);
  const soundEnabled = useNotificationsStore((s) => s.soundEnabled);
  const setSoundEnabled = useNotificationsStore((s) => s.setSoundEnabled);
  const loadSoundPreference = useNotificationsStore((s) => s.loadSoundPreference);

  useEffect(() => {
    if (userId) loadSoundPreference(userId);
  }, [userId, loadSoundPreference]);

  return (
    <Section
      title={t.settings.preferencesTitle}
      description={t.settings.preferencesDescription}
      icon={<SlidersHorizontal />}
    >
      <div className="flex flex-col divide-y divide-border">
        <PreferenceRow
          title={t.settings.language}
          hint={t.settings.languageHint}
          control={
            <SegmentedControl
              ariaLabel={t.settings.language}
              value={locale}
              onChange={(value) => {
                if (isLocale(value)) setLocale(value);
              }}
              options={[
                { value: "ar", label: <span lang="ar">{t.settings.languageArabic}</span> },
                { value: "en", label: <span lang="en">{t.settings.languageEnglish}</span> },
              ]}
            />
          }
        />
        <PreferenceRow
          title={t.settings.theme}
          hint={t.settings.themeHint}
          control={
            <SegmentedControl
              ariaLabel={t.settings.theme}
              value={theme}
              onChange={(value) => setTheme(value === "dark" ? "dark" : "light")}
              options={[
                {
                  value: "light",
                  label: (
                    <>
                      <Sun className="size-4" aria-hidden="true" />
                      {t.settings.themeLight}
                    </>
                  ),
                },
                {
                  value: "dark",
                  label: (
                    <>
                      <Moon className="size-4" aria-hidden="true" />
                      {t.settings.themeDark}
                    </>
                  ),
                },
              ]}
            />
          }
        />
        {userId ? (
          <PreferenceRow
            title={t.settings.notificationSound}
            hint={t.settings.notificationSoundHint}
            control={
              <button
                type="button"
                role="switch"
                aria-checked={soundEnabled}
                aria-label={t.settings.notificationSound}
                onClick={() => setSoundEnabled(userId, !soundEnabled)}
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  soundEnabled ? "bg-primary" : "bg-border-strong",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-block size-5 rounded-full bg-card shadow-sm transition-transform",
                    soundEnabled ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0.5 rtl:-translate-x-0.5",
                  )}
                />
              </button>
            }
          />
        ) : null}
      </div>
    </Section>
  );
}

// ── Page ────────────────────────────────────────────────────────────────

type SettingsTab = "company" | "account" | "security" | "preferences" | "notifications";
const TABS: SettingsTab[] = ["company", "account", "security", "preferences", "notifications"];

/** ?tab= keeps the open section across reloads and makes it linkable. */
function useTabParam(allowed: SettingsTab[]): [SettingsTab, (tab: string) => void] {
  const [tab, setTab] = useState<SettingsTab>("company");
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab") as SettingsTab | null;
    if (wanted && allowed.includes(wanted)) setTab(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once on mount
  }, []);
  const change = (next: string) => {
    if (!allowed.includes(next as SettingsTab)) return;
    setTab(next as SettingsTab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url.toString());
  };
  return [tab, change];
}

export default function SettingsPage() {
  const { t } = useI18n();
  const managed = useManagedMarket();
  const profile = useLoad(loadProfile);
  const user = useAuthStore((s) => s.user);
  // Both portal audiences (suppliers and cabin factories) get notifications.
  const showNotifications = canUsePortal(user?.role);
  const isTraderRole = user?.role === "TRADER";
  const allowed = showNotifications ? TABS : TABS.filter((x) => x !== "notifications");
  const [tab, setTab] = useTabParam(allowed);

  const items: Array<{ value: SettingsTab; label: string; icon: React.ReactNode }> = [
    { value: "company", label: t.settings.tabCompany, icon: <Building2 aria-hidden="true" /> },
    { value: "account", label: t.settings.tabAccount, icon: <UserRound aria-hidden="true" /> },
    { value: "security", label: t.settings.tabSecurity, icon: <Lock aria-hidden="true" /> },
    { value: "preferences", label: t.settings.tabPreferences, icon: <SlidersHorizontal aria-hidden="true" /> },
    ...(showNotifications
      ? [{ value: "notifications" as const, label: t.settings.notifications, icon: <Bell aria-hidden="true" /> }]
      : []),
  ];

  return (
    <div className="flex flex-col">
      <PageHeader title={t.settings.title} description={t.settings.description} />

      {/* A side rail on desktop (the start edge: right in Arabic), a scrolling
          strip of the same items on phones. Each section saves on its own. */}
      <Tabs value={tab} onValueChange={setTab} className="gap-6 lg:grid lg:grid-cols-[224px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <TabsList
          aria-label={t.settings.split.rail}
          className={cn(
            "h-auto w-full gap-1 border-0 bg-transparent p-0 sm:w-full",
            "lg:sticky lg:top-24 lg:flex-col lg:items-stretch lg:overflow-visible",
          )}
        >
          {items.map((item) => (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className={cn(
                "h-11 min-h-11 flex-none justify-start gap-2 rounded-md px-4 text-sm font-medium text-text-muted",
                "hover:bg-muted hover:text-foreground lg:h-12 lg:w-full [&_svg]:size-5",
                "data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-1",
              )}
            >
              {item.icon}
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="min-w-0">
          <TabsContent value="company" className="flex flex-col gap-6">
            <SaveAllProvider>
            <ProfileGate profile={profile}>
              {(data) => (
                <>
                  <StoreProfileForm profile={data} />
                  <LegalForm profile={data} />
                  <AddressForm profile={data} />
                </>
              )}
            </ProfileGate>
            {/* Opening hours are a parts-trader profile field (customers see them after «تواصل»). */}
            {isTraderRole && !managed ? <OpeningHoursCard /> : null}
            {/* Store-order coverage (governorates), as the app's trader/coverage screen. */}
            {isTraderRole ? <CoverageCard /> : null}
            </SaveAllProvider>
          </TabsContent>
          <TabsContent value="account">
            <ProfileGate profile={profile}>{(data) => <AccountForm profile={data} />}</ProfileGate>
          </TabsContent>
          <TabsContent value="security" className="flex flex-col gap-6">
            <PasswordForm />
            <DeleteAccountCard />
          </TabsContent>
          <TabsContent value="preferences">
            <Preferences />
          </TabsContent>

          {/* Notifications — WhatsApp link for suppliers and cabin factories alike */}
          {showNotifications && (
            <TabsContent value="notifications" className="flex flex-col gap-6">
              <MobilePhoneCard />
              <WhatsAppNotificationsCard />
            </TabsContent>
          )}
        </div>
      </Tabs>
    </div>
  );
}
