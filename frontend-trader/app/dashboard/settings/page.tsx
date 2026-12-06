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
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserRound,
  Bell,
} from "lucide-react";

import { useLoad, type LoadState } from "@/components/dashboard/use-load";
import { ErrorState, LoadingState, PageHeader, Section, SegmentedControl } from "@/components/portal";
import { CoverageCard } from "@/components/settings/CoverageCard";
import { OpeningHoursCard } from "@/components/settings/OpeningHoursCard";
import { WhatsAppNotificationsCard } from "@/components/settings/WhatsAppNotificationsCard";
import { MobilePhoneCard } from "@/components/settings/MobilePhoneCard";
import { DeleteAccountCard } from "@/components/settings/DeleteAccountCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { resolveAssetUrl } from "@/lib/asset-url";
import { interpolate, isLocale, useI18n } from "@/lib/i18n";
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
        <p id={`${id}-error`} className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">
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
      className="flex items-start gap-2 rounded border border-destructive/30 bg-destructive-soft px-3 py-2.5 text-sm text-destructive"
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
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{title}</span>
        <span className="text-xs leading-relaxed text-muted-foreground">{hint}</span>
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
  if (profile.loading || !profile.data) return <LoadingState variant="detail" />;
  return <>{children(profile.data)}</>;
}

// ── Company tab ─────────────────────────────────────────────────────────

function CompanyForm({ profile }: { profile: SettingsProfile }) {
  const { t, locale } = useI18n();
  const sections = useLoad(loadSections);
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
        companyName: z.string().trim().min(2, interpolate(t.validation.minLength, { min: 2 })),
        phone: z.string().trim().regex(PHONE_PATTERN, t.validation.invalidPhone),
        description: z.string(),
        descriptionAr: z.string(),
        commercialRecord: z.string(),
        taxId: z.string(),
        address: z.string(),
        city: z.string(),
        governorate: z.string(),
        pickupSectionId: z.string(),
      }),
    [t],
  );
  type CompanyValues = z.infer<typeof schema>;

  const toValues = (p: SettingsProfile): CompanyValues => ({
    companyName: p.companyName ?? "",
    phone: p.user?.phone || p.phone || "",
    description: p.description ?? "",
    descriptionAr: p.descriptionAr ?? "",
    commercialRecord: p.commercialRecord ?? "",
    taxId: p.taxId ?? "",
    address: p.address ?? "",
    city: p.city ?? "",
    governorate: p.governorate ?? "",
    pickupSectionId: p.pickupSectionId ?? "",
  });

  const form = useForm<CompanyValues>({ resolver: zodResolver(schema), defaultValues: toValues(profile) });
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

  const onSubmit = async (values: CompanyValues) => {
    setFormError(null);
    const payload: Record<string, string | null> = {};
    (Object.keys(values) as Array<keyof CompanyValues>).forEach((key) => {
      if (dirtyFields[key]) payload[key] = values[key].trim();
    });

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

  const sectionName = (s: PickupSection) => (locale === "ar" ? s.nameAr || s.name : s.name || s.nameAr || "");
  const pickupValue = form.watch("pickupSectionId") || NO_PICKUP;
  const companyName = form.watch("companyName");

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
      <Section title={t.settings.companyTitle} description={t.settings.companyInfoDescription} icon={<Building2 />}>
        <div className="flex flex-col gap-5">
          {/* Logo */}
          <div className="flex flex-col gap-2">
            <Label htmlFor={logoInputId}>{t.settings.logo}</Label>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface">
                {showLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- blob: previews and API-hosted uploads
                  <img
                    src={previewUrl ?? ""}
                    alt={interpolate(t.settings.logoAlt, { name: companyName || profile.companyName || "" })}
                    onError={() => setLogoBroken(true)}
                    className="size-full overflow-hidden break-all object-contain text-[10px] leading-tight text-muted-foreground"
                  />
                ) : (
                  <Building2 className="size-7 text-muted-foreground" aria-hidden="true" />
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
                  <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                    <ImageUp aria-hidden="true" />
                    {previewUrl ? t.settings.logoChange : t.settings.logoUpload}
                  </Button>
                  {logoRemoved ? (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setLogoRemoved(false)}>
                      <RotateCcw aria-hidden="true" />
                      {t.settings.logoUndo}
                    </Button>
                  ) : previewUrl ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                      onClick={removeLogo}
                    >
                      <Trash2 aria-hidden="true" />
                      {t.settings.logoRemove}
                    </Button>
                  ) : null}
                </div>
                <p id={`${logoInputId}-hint`} className="text-xs text-muted-foreground">
                  {logoRemoved
                    ? t.settings.logoWillBeRemoved
                    : logoFile
                      ? t.settings.logoWillBeUploaded
                      : t.settings.logoHint}
                </p>
                {logoError ? (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {logoError}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <Field id="phone" label={t.settings.phone} required error={errors.phone?.message}>
              <Input
                id="phone"
                type="tel"
                dir="ltr"
                autoComplete="tel"
                className="text-start"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={describedBy("phone", errors.phone)}
                {...form.register("phone")}
              />
            </Field>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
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
        </div>
      </Section>

      <Section title={t.settings.legalTitle} icon={<Info />}>
        <div className="flex flex-col gap-5">
          <p className="flex items-start gap-2 rounded border border-info/20 bg-info-soft px-3 py-2.5 text-sm text-foreground/80">
            <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
            {t.settings.legalNote}
          </p>
          <div className="grid gap-5 md:grid-cols-3">
            <Field id="companyName" label={t.settings.companyName} required error={errors.companyName?.message}>
              <Input
                id="companyName"
                autoComplete="organization"
                aria-invalid={Boolean(errors.companyName)}
                aria-describedby={describedBy("companyName", errors.companyName)}
                {...form.register("companyName")}
              />
            </Field>
            <Field id="commercialRecord" label={t.settings.commercialRecord}>
              <Input id="commercialRecord" dir="ltr" className="text-start" {...form.register("commercialRecord")} />
            </Field>
            <Field id="taxId" label={t.settings.taxId}>
              <Input id="taxId" dir="ltr" className="text-start" {...form.register("taxId")} />
            </Field>
          </div>
        </div>
      </Section>

      <Section title={t.settings.addressTitle}>
        <div className="flex flex-col gap-5">
          <div className="grid gap-5 md:grid-cols-3">
            <Field id="address" label={t.settings.address} className="md:col-span-3">
              <Input id="address" autoComplete="street-address" {...form.register("address")} />
            </Field>
            <Field id="city" label={t.settings.city}>
              <Input id="city" autoComplete="address-level2" {...form.register("city")} />
            </Field>
            <Field id="governorate" label={t.settings.governorate}>
              {(sections.data ?? []).length > 0 ? (
                <select
                  id="governorate"
                  autoComplete="address-level1"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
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
                <Input id="governorate" autoComplete="address-level1" {...form.register("governorate")} />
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
                  className="w-full"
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
                <p className="flex flex-wrap items-center gap-2 text-xs text-destructive">
                  {t.settings.pickupLoadFailed}
                  <Button type="button" variant="link" size="sm" className="h-auto text-xs" onClick={sections.reload}>
                    {t.common.retry}
                  </Button>
                </p>
              ) : null}
            </Field>
          </div>
        </div>
      </Section>

      {formError ? <FormAlert message={formError} /> : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
          {isSubmitting ? <ButtonLoading /> : null}
          {isSubmitting ? t.common.saving : t.settings.saveChanges}
        </Button>
      </div>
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
        <div className="flex flex-col gap-5">
          <div className="grid gap-5 md:grid-cols-2">
            <Field id="name" label={t.settings.name} required error={errors.name?.message}>
              <Input
                id="name"
                autoComplete="name"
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
                className="text-start"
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
                className="md:col-span-2 md:max-w-[calc(50%-0.625rem)]"
              >
                <Input
                  id="accountCurrentPassword"
                  type="password"
                  autoComplete="current-password"
                  aria-required="true"
                  aria-invalid={Boolean(errors.currentPassword)}
                  aria-describedby={describedBy("accountCurrentPassword", errors.currentPassword, true)}
                  {...form.register("currentPassword")}
                />
              </Field>
            ) : null}
          </div>
          {formError ? <FormAlert message={formError} /> : null}
          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
              {isSubmitting ? <ButtonLoading /> : null}
              {isSubmitting ? t.common.saving : t.settings.saveChanges}
            </Button>
          </div>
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
          newPassword: z.string().min(8, interpolate(t.validation.passwordMin, { min: 8 })),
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
        <div className="flex max-w-xl flex-col gap-5">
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
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={describedBy("confirmPassword", errors.confirmPassword)}
              {...form.register("confirmPassword")}
            />
          </Field>
          {formError ? <FormAlert message={formError} /> : null}
          <div>
            <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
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

export default function SettingsPage() {
  const { t } = useI18n();
  const profile = useLoad(loadProfile);
  const user = useAuthStore((s) => s.user);
  // Both portal audiences (suppliers and cabin factories) get notifications.
  const showNotifications = canUsePortal(user?.role);
  const isTraderRole = user?.role === "TRADER";

  return (
    <div className="flex flex-col">
      <PageHeader title={t.settings.title} description={t.settings.description} />

      <Tabs defaultValue="company" className="gap-6">
        <TabsList className="w-full sm:w-fit max-[420px]:[&_svg]:hidden">
          <TabsTrigger value="company">
            <Building2 aria-hidden="true" />
            {t.settings.tabCompany}
          </TabsTrigger>
          <TabsTrigger value="account">
            <UserRound aria-hidden="true" />
            {t.settings.tabAccount}
          </TabsTrigger>
          <TabsTrigger value="security">
            <Lock aria-hidden="true" />
            {t.settings.tabSecurity}
          </TabsTrigger>
          <TabsTrigger value="preferences">
            <SlidersHorizontal aria-hidden="true" />
            {t.settings.tabPreferences}
          </TabsTrigger>
          {showNotifications && (
            <TabsTrigger value="notifications">
              <Bell aria-hidden="true" />
              {t.settings.notifications}
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="company">
          <ProfileGate profile={profile}>{(data) => <CompanyForm profile={data} />}</ProfileGate>
          {/* Opening hours are a parts-trader profile field (customers see them after «تواصل»). */}
          {isTraderRole ? <div className="mt-6"><OpeningHoursCard /></div> : null}
          {/* Store-order coverage (governorates), as the app's trader/coverage screen. */}
          {isTraderRole ? <div className="mt-6"><CoverageCard /></div> : null}
        </TabsContent>
        <TabsContent value="account">
          <ProfileGate profile={profile}>{(data) => <AccountForm profile={data} />}</ProfileGate>
        </TabsContent>
        <TabsContent value="security" className="space-y-6">
          <PasswordForm />
          <DeleteAccountCard />
        </TabsContent>
        <TabsContent value="preferences">
          <Preferences />
        </TabsContent>

        {/* Notifications Tab — WhatsApp link for suppliers and cabin factories alike */}
        {showNotifications && (
          <TabsContent value="notifications" className="space-y-6">
            <MobilePhoneCard />
            <WhatsAppNotificationsCard />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
