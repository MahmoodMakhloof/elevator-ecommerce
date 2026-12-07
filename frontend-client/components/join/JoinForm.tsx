"use client";

import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CheckCircle2, Clock, Factory, Loader2, Package, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api/client";
import {
  EMPTY_APPLICATION,
  partnerApplicationSchema,
  serverMessage,
  toPartnerApplicationPayload,
  type PartnerApplicationForm,
  type PartnerKind,
} from "@/lib/join/application";
import { useJoinFormat } from "./shared";

/** The trader portal, where an auto-approved supplier signs in with the same phone number. */
const TRADER_PORTAL = (process.env.NEXT_PUBLIC_TRADER_URL || "https://trader.montralift.com").replace(/\/+$/, "");

type SubmitError = { title: string; body: string; tone: "warning" | "destructive" };

export function JoinForm({
  kind,
  onKindChange,
}: {
  kind: PartnerKind;
  onKindChange: (kind: PartnerKind) => void;
}) {
  const { L } = useJoinFormat();
  const [result, setResult] = useState<{ reference: string; phone: string; autoApproved?: boolean } | null>(null);
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  // Governorates come from the geo API (docs/GEOGRAPHY.md); free text only if it is unreachable.
  const [regions, setRegions] = useState<Array<{ id: string; nameAr: string; nameEn: string }> | null>(null);
  useEffect(() => {
    let off = false;
    apiClient
      .getRegions("EG")
      .then((list) => !off && setRegions(Array.isArray(list) ? list : []))
      .catch(() => !off && setRegions([]));
    return () => {
      off = true;
    };
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PartnerApplicationForm>({
    resolver: zodResolver(partnerApplicationSchema),
    defaultValues: { ...EMPTY_APPLICATION, kind },
  });

  useEffect(() => {
    if (result) successRef.current?.focus();
  }, [result]);

  const errorText = (code: string | undefined) => {
    switch (code) {
      case "required":
        return L("هذه الخانة مطلوبة (حرفين على الأقل).", "This field is required (at least 2 characters).");
      case "tooLong":
        return L("النص طويل زيادة.", "This is too long.");
      case "phone":
        return L(
          "اكتب رقم موبايل مصري صحيح، مثل 01012345678.",
          "Enter a valid Egyptian mobile, e.g. 01012345678."
        );
      case "email":
        return L("البريد الإلكتروني غير صحيح.", "That email doesn't look right.");
      default:
        return code ? L("راجع هذه الخانة.", "Please check this field.") : undefined;
    }
  };

  const onSubmit = async (values: PartnerApplicationForm) => {
    setSubmitError(null);
    const payload = toPartnerApplicationPayload({ ...values, kind });
    const region = regions?.find((r) => r.nameAr === payload.governorate || r.nameEn === payload.governorate);
    if (region) payload.regionId = region.id;
    try {
      const res = await apiClient.submitPartnerApplication(payload);
      setResult({ reference: res.reference, phone: payload.phone, autoApproved: res.autoApproved === true });
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 429) {
        setSubmitError({
          tone: "warning",
          title: L("انتظر قليل وجرّب مرة أخرى", "Please try again a bit later"),
          body: L(
            "وصلتنا طلبات كثيرة من نفس الجهاز في وقت قصير. جرّب مرة أخرى بعد ساعة، أو تواصل معنا على واتساب.",
            "We've received many requests from this device in a short time. Try again in an hour, or reach us on WhatsApp."
          ),
        });
      } else if (status === 400) {
        setSubmitError({
          tone: "destructive",
          title: L("في بيانات محتاجة تتراجع", "Some details need another look"),
          body:
            serverMessage(axios.isAxiosError(err) ? err.response?.data : null) ??
            L("راجع البيانات وجرّب مرة أخرى.", "Please check your details and try again."),
        });
      } else {
        setSubmitError({
          tone: "destructive",
          title: L("الطلب موصلش", "Your application didn't go through"),
          body: L(
            "حدثت مشكلة في الاتصال. تأكد من اتصالك بالإنترنت وجرّب مرة أخرى.",
            "There was a connection problem. Check your internet and try again."
          ),
        });
      }
    }
  };

  if (result?.autoApproved) {
    // partners.autoApproveSuppliers: the account is open now (unverified); no «قيد المراجعة».
    return (
      <div data-testid="join-ready" className="space-y-5 rounded-xl border border-success/30 bg-card p-5 shadow-sm" role="status">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <h3 ref={successRef} tabIndex={-1} className="text-xl font-bold focus:outline-none">
              {L("حسابك جاهز", "Your account is ready")}
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {L(
                "وثّقنا رقمك وفتحنا حسابك. سجّل الدخول بالرقم نفسه لتبدأ، وستراجع الإدارة بيانات نشاطك لاحقًا.",
                "We verified your number and opened your account. Sign in with the same number to start; our team will review your business details later.",
              )}
            </p>
            <p dir="ltr" className="inline-block rounded-md border border-border bg-surface px-3 py-1 font-mono text-sm font-bold tracking-wider">
              {result.reference}
            </p>
          </div>
        </div>
        <a
          href={`${TRADER_PORTAL}/login`}
          className="focus-ring press flex h-12 w-full items-center justify-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover"
        >
          {L("سجّل الدخول", "Sign in")}
        </a>
      </div>
    );
  }

  if (result) {
    return (
      <div className="space-y-5 rounded-xl border border-success/30 bg-card p-5 shadow-sm sm:p-5" role="status">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <h3 ref={successRef} tabIndex={-1} className="text-xl font-bold focus:outline-none">
              {L("طلبك وصل — شكراً!", "Application received — thank you!")}
            </h3>
            <p className="text-sm text-muted-foreground">{L("رقم طلبك المرجعي:", "Your reference:")}</p>
            <p dir="ltr" className="inline-block rounded-md border border-border bg-surface px-3 py-1 font-mono text-lg font-bold tracking-wider">
              {result.reference}
            </p>
          </div>
        </div>
        <p className="leading-relaxed">
          {L("فريق مونترا سيتواصل معك خلال يوم عمل على هذا الرقم: ", "The Montra team will contact you within one working day on: ")}
          <span dir="ltr" className="font-semibold">
            {result.phone}
          </span>
        </p>
        <div>
          <p className="mb-2 text-sm font-semibold">{L("ما سيحدث بعد ذلك", "What happens next")}</p>
          <ol className="space-y-2 text-sm text-muted-foreground">
            {[
              L("نراجع بياناتك ونتواصل معك للاتفاق على التفاصيل.", "We review your details and call you to agree the details."),
              L(
                "نفتح لك الحساب ونرسل لك إشعارًا (بريدًا إلكترونيًا أو رسالة) فور جاهزيته، وتسجّل الدخول برقم الهاتف نفسه.",
                "We open your account and notify you (email or text) as soon as it is ready. You sign in with the same phone number."
              ),
              L(
                "تضبط بيانات شركتك وتربط واتساب وتضيف أسعارك — ثم تبدأ في استقبال الطلبات.",
                "You set up your company, link WhatsApp, add your prices — and start receiving orders."
              ),
            ].map((t, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                {t}
              </li>
            ))}
          </ol>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="size-3.5" aria-hidden />
          {L("إذا أرسلت الطلب مرة أخرى بنفس الرقم، سيصلك نفس الرقم المرجعي.", "Sending again with the same number returns the same reference.")}
        </p>
      </div>
    );
  }

  const field = (name: keyof PartnerApplicationForm) => ({
    id: `join-${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `join-${name}-error` : undefined,
    ...register(name),
  });
  const fieldError = (name: keyof PartnerApplicationForm) =>
    errors[name] ? (
      <p id={`join-${name}-error`} className="text-xs font-medium text-destructive">
        {errorText(errors[name]?.message)}
      </p>
    ) : null;
  const optional = <span className="text-xs font-normal text-muted-foreground">({L("اختياري", "optional")})</span>;

  const kinds: Array<{ value: PartnerKind; title: string; desc: string; Icon: typeof Package }> = [
    {
      value: "SUPPLIER",
      title: L("مورد قطع غيار", "Parts supplier"),
      desc: L("تبيع قطع غيار أسانسير لشركات التركيب والصيانة.", "You sell elevator parts to installers and maintainers."),
      Icon: Package,
    },
    {
      value: "CABIN_FACTORY",
      title: L("مصنع كبائن", "Cabin factory"),
      desc: L("تصنّع كبائن أسانسير حسب الطلب.", "You build elevator cabins to order."),
      Icon: Factory,
    },
  ];

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <fieldset>
        <legend className="mb-3 text-sm font-medium">{L("من أنت؟", "What's your business?")}</legend>
        <div role="radiogroup" aria-label={L("نوع النشاط", "Business type")} className="grid gap-3 sm:grid-cols-2">
          {kinds.map(({ value, title, desc, Icon }) => {
            const checked = kind === value;
            return (
              <label
                key={value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  checked ? "border-primary bg-accent/40" : "border-border bg-card hover:border-border-strong"
                )}
              >
                <input
                  type="radio"
                  name="join-kind"
                  value={value}
                  checked={checked}
                  onChange={() => onKindChange(value)}
                  className="sr-only"
                />
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-lg",
                    checked ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-xs text-muted-foreground">{desc}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="join-companyName">
            {kind === "CABIN_FACTORY" ? L("اسم المصنع", "Factory name") : L("اسم الشركة", "Company name")}
          </Label>
          <Input autoComplete="organization" {...field("companyName")} />
          {fieldError("companyName")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="join-contactName">{L("اسم المسؤول", "Contact name")}</Label>
          <Input autoComplete="name" {...field("contactName")} />
          {fieldError("contactName")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="join-phone">{L("رقم الموبايل (واتساب)", "Mobile (WhatsApp)")}</Label>
          <Input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            placeholder="01012345678"
            className="text-start rtl:placeholder:text-end"
            {...field("phone")}
          />
          {fieldError("phone")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="join-email">
            {L("البريد الإلكتروني", "Email")} {optional}
          </Label>
          <Input type="email" autoComplete="email" dir="ltr" className="text-start" {...field("email")} />
          {fieldError("email")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="join-governorate">{L("المحافظة", "Governorate")}</Label>
          {regions && regions.length > 0 ? (
            <select
              autoComplete="address-level1"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              {...field("governorate")}
            >
              <option value="">{L("اختر المحافظة", "Choose the governorate")}</option>
              {regions.map((r) => (
                <option key={r.id} value={r.nameAr}>
                  {L(r.nameAr, r.nameEn)}
                </option>
              ))}
            </select>
          ) : (
            <Input autoComplete="address-level1" placeholder={L("مثلاً: القاهرة", "e.g. Cairo")} {...field("governorate")} />
          )}
          {fieldError("governorate")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="join-city">
            {L("المدينة / المنطقة", "City / area")} {optional}
          </Label>
          <Input autoComplete="address-level2" {...field("city")} />
          {fieldError("city")}
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="join-commercialRecord">
            {L("رقم السجل التجاري", "Commercial record no.")} {optional}
          </Label>
          <Input dir="ltr" className="text-start" {...field("commercialRecord")} />
          {fieldError("commercialRecord")}
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="join-specialties">
            {kind === "CABIN_FACTORY"
              ? L("تصنّع ماذا / أنواع الكبائن والخامات", "What you build / cabin types and materials")
              : L("تبيع ماذا / الماركات التي تتعامل معاها", "What you sell / brands you carry")}{" "}
            {optional}
          </Label>
          <Textarea className="min-h-[88px]" {...field("specialties")} />
          {fieldError("specialties")}
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="join-message">
            {L("رسالة لفريق مونترا", "Message to the Montra team")} {optional}
          </Label>
          <Textarea className="min-h-[88px]" {...field("message")} />
          {fieldError("message")}
        </div>
      </div>

      {/* Honeypot: hidden from people and assistive tech; bots fill it. */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor="join-website">Website</label>
        <input id="join-website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      {submitError && (
        <Alert variant={submitError.tone}>
          <AlertTriangle className="size-4" aria-hidden />
          <AlertTitle>{submitError.title}</AlertTitle>
          <AlertDescription>{submitError.body}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {L(
            "التقديم مجاني. بياناتك تصل إلى فريق مونترا فقط.",
            "Applying is free. Your details only go to the Montra team."
          )}
        </p>
        <Button type="submit" variant="electric" size="lg" disabled={isSubmitting} aria-busy={isSubmitting} className="w-full sm:w-auto">
          {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          {L("أرسل طلب الانضمام", "Send application")}
        </Button>
      </div>
    </form>
  );
}
