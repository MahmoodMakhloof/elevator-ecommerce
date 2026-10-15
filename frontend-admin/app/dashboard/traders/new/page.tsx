"use client";

import { Suspense, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Store } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { LoadingState, PageHeader, Section } from "@/components/admin";
import {
  PartnerPrefillNotice,
  markPartnerApplicationApproved,
  usePartnerPrefill,
} from "@/components/partner-applications/partner-prefill";

const registerTraderSchema = z.object({
  name: z.string().min(2, "يجب ألا يقل الاسم عن حرفين"),
  email: z.string().email("البريد الإلكتروني غير صالح"),
  password: z.string().min(6, "يجب ألا تقل كلمة المرور عن 6 أحرف"),
  phone: z.string().min(10, "يجب ألا يقل رقم الهاتف عن 10 أرقام"),
  companyName: z.string().min(2, "يجب ألا يقل اسم الشركة عن حرفين"),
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
  description: "إنشاء حساب مورد يدخل به المالك إلى بوابة الموردين",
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    submittingRef.current = true;
    setError(null);
    setLoading(true);
    try {
      await apiClient.registerTrader(data);
      toast.success("تم إنشاء التاجر بنجاح");
      await markPartnerApplicationApproved(prefill.applicationId);
      router.push("/dashboard/traders");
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

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">الاسم الكامل *</Label>
              <Input id="name" type="text" placeholder="أحمد محمد" {...register("name")} />
              {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">البريد الإلكتروني *</Label>
              <Input id="email" type="email" dir="ltr" placeholder="you@example.com" {...register("email")} />
              {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">رقم الهاتف *</Label>
              <Input id="phone" type="tel" dir="ltr" placeholder="+201234567890" {...register("phone")} />
              {errors.phone && <p className="text-sm text-destructive">{errors.phone.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">كلمة المرور *</Label>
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
          </div>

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
