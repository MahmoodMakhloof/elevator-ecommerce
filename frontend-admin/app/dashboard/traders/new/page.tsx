"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Store, AlertTriangle } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { marketCompleteAdmin } from "@/lib/market-complete";
import { apiErrorText } from "@/lib/i18n";
import { LoadingState, PageHeader, Section } from "@/components/admin";
import { CategoryChips, CountryChips, CountrySelect, useCountries, useFlatCategories } from "@/components/market/pickers";
import { TRADER_WARNING } from "@/lib/market";
import { splitList } from "@/lib/partner-applications";
import {
  PartnerPrefillNotice,
  markPartnerApplicationApproved,
  usePartnerPrefill,
} from "@/components/partner-applications/partner-prefill";

const registerTraderSchema = z.object({
  name: z.string().min(2, "يجب ألا يقل الاسم عن حرفين"),
  // Optional: the owner signs in to the business app with the phone (WhatsApp code).
  email: z.union([z.literal(""), z.string().email("البريد الإلكتروني غير صالح")]).optional(),
  password: z.union([z.literal(""), z.string().min(10, "يجب ألا تقل كلمة المرور عن 10 أحرف")]).optional(),
  phone: z.string().min(8, "رقم الجوال غير صحيح"),
  // Required unless the trader is «خفيف» (checked in onSubmit); then it defaults to the name.
  companyName: z.string().optional(),
  description: z.string().optional(),
  commercialRecord: z.string().optional(),
  taxId: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  governorate: z.string().optional(),
});

type RegisterTraderFormData = z.infer<typeof registerTraderSchema>;

const HEADER = {
  title: "تاجر جديد",
  description: "إنشاء حساب مورد يدخل به المالك إلى تطبيق الأعمال برقم جواله (رمز واتساب) أو إلى بوابة الموردين بالبريد",
  backHref: "/dashboard/traders",
  backLabel: "التجار",
};

// useSearchParams (the join-application prefill) must sit under Suspense.
export default function NewTraderPage() {
  return (
    <Suspense
      fallback={
        <div>
          <PageHeader {...HEADER} />
          <LoadingState variant="detail" />
        </div>
      }
    >
      <NewTraderForm />
    </Suspense>
  );
}

function NewTraderForm() {
  const router = useRouter();
  const prefill = usePartnerPrefill();
  // «مهمة: دوّر على مورّد»: the trader added from a task gets linked to it and receives the newest open matching requests.
  const taskParams = useSearchParams();
  const taskId = taskParams.get("taskId");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const countries = useCountries();
  const categories = useFlatCategories();
  const [countryCode, setCountryCode] = useState(prefill.defaults.countryCode ?? taskParams.get("countryCode") ?? "EG");
  const [categoryIds, setCategoryIds] = useState<string[]>(() => splitList(prefill.defaults.categoryIds ?? taskParams.get("categoryId") ?? undefined));
  const [served, setServed] = useState<string[]>(() => splitList(prefill.defaults.servedCountries));
  const [founding, setFounding] = useState(false);
  // «تاجر خفيف»: WhatsApp-only; name, phone, governorate and categories are enough.
  const [light, setLight] = useState(false);
  // The home country is never also an export country.
  useEffect(() => setServed((s) => s.filter((c) => c !== countryCode)), [countryCode]);
  // Guards a second Enter press before the disabled state renders.
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterTraderFormData>({
    resolver: zodResolver(registerTraderSchema),
    defaultValues: prefill.defaults,
  });

  const onSubmit = async (data: RegisterTraderFormData) => {
    if (submittingRef.current) return;
    if (!light && (data.companyName?.trim().length ?? 0) < 2) {
      setError("اسم الشركة مطلوب (حرفان على الأقل)");
      return;
    }
    if (light && !(data.governorate ?? "").trim()) {
      setError("المحافظة مطلوبة للتاجر الخفيف");
      return;
    }
    submittingRef.current = true;
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.createTraderAdmin({
        ...data,
        companyName: data.companyName?.trim() || undefined,
        email: light ? undefined : data.email || undefined,
        password: light ? undefined : data.password || undefined,
        ...(light ? { description: undefined, commercialRecord: undefined, taxId: undefined, address: undefined, city: undefined, light: true } : {}),
        countryCode,
        interestCategoryIds: categoryIds,
        servedCountries: served,
        isFoundingTrader: founding || undefined,
        partnerApplicationId: prefill.applicationId ?? undefined,
      });
      toast.success("تم إنشاء التاجر بنجاح");
      for (const w of res.warnings ?? []) toast(TRADER_WARNING[w] ?? w, { icon: <AlertTriangle aria-hidden className="size-4 shrink-0 text-warning" strokeWidth={1.75} />, duration: 8000 });
      await markPartnerApplicationApproved(prefill.applicationId);
      if (taskId && res.traderProfile) {
        try {
          const linked = await marketCompleteAdmin.linkSupplierTaskTrader(taskId, res.traderProfile.id);
          toast.success(`اتربط بالمهمة، ووصله ${linked.sent} طلب مفتوح`);
        } catch (e) {
          toast.error(`التاجر اتعمل لكن ربطه بالمهمة فشل: ${apiErrorText(e)}`);
        }
      }
      router.push(res.traderProfile ? `/dashboard/traders/${res.traderProfile.id}` : "/dashboard/traders");
    } catch (e) {
      const message = `تعذّر إنشاء التاجر: ${apiErrorText(e)}`;
      toast.error(message);
      setError(message);
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader {...HEADER} />

      <Section
        title="بيانات التاجر"
        description="أدخل بيانات حساب التاجر الجديد. حسابات التجار يُنشئها المسؤول فقط."
        icon={<Store />}
        className="max-w-3xl"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <PartnerPrefillNotice prefill={prefill} />
          {error && (
            <div role="alert" className="rounded-md bg-destructive-soft p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1 rounded-md border p-4">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} />
              تاجر خفيف (واتساب فقط)
            </label>
            <p className="text-xs text-muted-foreground">
              بالاسم والجوال والمحافظة والأقسام فقط: تصله الطلبات على واتساب ويردّ من رابط بلا تطبيق ولا كلمة مرور. لو سجّل لاحقًا بنفس الرقم (رمز واتساب) يدخل نفس الحساب بكل تاريخه وتقييماته.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">الاسم الكامل *</Label>
              <Input id="name" type="text" placeholder="أحمد محمد" {...register("name")} />
              {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
            </div>

            {!light && (
            <div className="space-y-2">
              <Label htmlFor="email">البريد الإلكتروني (اختياري)</Label>
              <Input id="email" type="email" dir="ltr" placeholder="you@example.com" {...register("email")} />
              {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
            </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="phone">رقم الجوال (للدخول) *</Label>
              <Input id="phone" type="tel" dir="ltr" placeholder="+966512345678" {...register("phone")} />
              <p className="text-xs text-muted-foreground">رقم محلي لدولة التاجر أو رقم دولي يبدأ بـ +.</p>
              {errors.phone && <p className="text-sm text-destructive">{errors.phone.message}</p>}
            </div>

            {!light && (
            <div className="space-y-2">
              <Label htmlFor="password">كلمة المرور (اختياري، للدخول بالبريد)</Label>
              <Input
                id="password"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                placeholder="••••••••"
                {...register("password")}
              />
              {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
            </div>
            )}
          </div>

          {!light && (
          <>
          <div className="space-y-2">
            <Label htmlFor="companyName">اسم الشركة *</Label>
            <Input id="companyName" type="text" placeholder="اسم الشركة" {...register("companyName")} />
            {errors.companyName && <p className="text-sm text-destructive">{errors.companyName.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">الوصف</Label>
            <Textarea id="description" rows={3} placeholder="اكتب نبذة عن النشاط…" {...register("description")} />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="commercialRecord">السجل التجاري</Label>
              <Input
                id="commercialRecord"
                type="text"
                dir="ltr"
                placeholder="رقم السجل التجاري"
                {...register("commercialRecord")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="taxId">الرقم الضريبي</Label>
              <Input id="taxId" type="text" dir="ltr" placeholder="123456789" {...register("taxId")} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="address">العنوان</Label>
              <Input id="address" type="text" placeholder="عنوان الشارع" {...register("address")} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="city">المدينة</Label>
              <Input id="city" type="text" placeholder="القاهرة" {...register("city")} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="governorate">المحافظة</Label>
              <Input id="governorate" type="text" placeholder="القاهرة" {...register("governorate")} />
            </div>
          </div>
          </>
          )}

          {light && (
            <div className="space-y-2">
              <Label htmlFor="governorate">المحافظة *</Label>
              <Input id="governorate" type="text" placeholder="القاهرة" {...register("governorate")} />
            </div>
          )}

          <div className="space-y-4 rounded-md border p-4">
            <p className="font-semibold">السوق المفتوح</p>
            <div className="space-y-2">
              <Label htmlFor="countryCode">دولة التاجر *</Label>
              <CountrySelect id="countryCode" value={countryCode} onChange={setCountryCode} countries={countries} />
              {countries.find((c) => c.code === countryCode)?.isEnabled === false && (
                <p className="text-xs text-warning-text">{TRADER_WARNING.COUNTRY_DISABLED}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>الأقسام التي يستقبل طلباتها</Label>
              <CategoryChips value={categoryIds} onChange={setCategoryIds} categories={categories} />
              {!categoryIds.length && <p className="text-xs text-warning-text">{TRADER_WARNING.NO_CATEGORIES}</p>}
            </div>
            <div className="space-y-2">
              <Label>يصدّر أيضًا إلى (اختياري)</Label>
              <CountryChips value={served} onChange={setServed} countries={countries} exclude={countryCode} />
            </div>
            {!light && (
            <div className="space-y-1">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={founding} onChange={(e) => setFounding(e.target.checked)} />
                تاجر مؤسس
              </label>
              <p className="text-xs text-muted-foreground">يصله الطلب الجديد قبل غيره ويأخذ اشتراكًا مجانيًا (المدة والحد الأقصى من إعدادات السوق).</p>
            </div>
            )}
          </div>

          <p className="text-sm text-muted-foreground">
            مصانع الكبائن تُنشأ من صفحة{" "}
            <Link href="/dashboard/cabin-manufacturers/new" className="font-medium text-primary hover:underline">
              مصانع الكبائن
            </Link>
            ؛ وكلاهما يعمل من بوابة الموردين نفسها.
          </p>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="outline" asChild>
              <Link href="/dashboard/traders">إلغاء</Link>
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? <ButtonLoading /> : "إنشاء التاجر"}
            </Button>
          </div>
        </form>
      </Section>
    </div>
  );
}
