"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { ButtonLoading } from "@/components/ui/loading";
import { toast } from "react-hot-toast";
import { ArrowLeft } from "lucide-react";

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

export default function NewTraderPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterTraderFormData>({
    resolver: zodResolver(registerTraderSchema),
  });

  const onSubmit = async (data: RegisterTraderFormData) => {
    setError(null);
    setLoading(true);
    try {
      await apiClient.registerTrader(data);
      toast.success("تم إنشاء التاجر بنجاح!");
      router.push("/dashboard/traders");
    } catch (err) {
      const message =
        typeof err === "object" && err && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response
              ?.data?.message ?? "تعذر إنشاء التاجر. يرجى المحاولة مرة أخرى."
          : "تعذر إنشاء التاجر. يرجى المحاولة مرة أخرى.";
      toast.error(message);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/traders">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            إنشاء تاجر جديد
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            تسجيل حساب تاجر جديد
          </p>
        </div>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>بيانات التاجر</CardTitle>
          <CardDescription>أدخل بيانات حساب التاجر الجديد</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {error && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">الاسم الكامل *</Label>
                <Input
                  id="name"
                  type="text"
                  placeholder="أحمد محمد"
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-sm text-destructive">
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">البريد الإلكتروني *</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-sm text-destructive">
                    {errors.email.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="phone">رقم الهاتف *</Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="+201234567890"
                  {...register("phone")}
                />
                {errors.phone && (
                  <p className="text-sm text-destructive">
                    {errors.phone.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">كلمة المرور *</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-sm text-destructive">
                    {errors.password.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="companyName">اسم الشركة *</Label>
              <Input
                id="companyName"
                type="text"
                placeholder="اسم شركتك"
                {...register("companyName")}
              />
              {errors.companyName && (
                <p className="text-sm text-destructive">
                  {errors.companyName.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">الوصف</Label>
              <Textarea
                id="description"
                placeholder="اكتب نبذة عن النشاط..."
                {...register("description")}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="commercialRecord">السجل التجاري</Label>
                <Input
                  id="commercialRecord"
                  type="text"
                  placeholder="CR123456"
                  {...register("commercialRecord")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="taxId">الرقم الضريبي</Label>
                <Input
                  id="taxId"
                  type="text"
                  placeholder="123456789"
                  {...register("taxId")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="address">العنوان</Label>
                <Input
                  id="address"
                  type="text"
                  placeholder="عنوان الشارع"
                  {...register("address")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="city">المدينة</Label>
                <Input
                  id="city"
                  type="text"
                  placeholder="القاهرة"
                  {...register("city")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="governorate">المحافظة</Label>
                <Input
                  id="governorate"
                  type="text"
                  placeholder="القاهرة"
                  {...register("governorate")}
                />
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <Button
                type="submit"
                className="shadow-lg hover:shadow-xl transition-all duration-300"
                disabled={loading}
                size="lg"
              >
                {loading ? <ButtonLoading /> : "إنشاء التاجر"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push("/dashboard/traders")}
                size="lg"
              >
                إلغاء
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

