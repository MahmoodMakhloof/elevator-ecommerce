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

// Password floor matches the backend DTO (@MinLength(8)); anything shorter is
// rejected server-side with a field list.
const createFactorySchema = z.object({
  name: z.string().min(2, "يجب ألا يقل الاسم عن حرفين"),
  email: z.string().email("البريد الإلكتروني غير صالح"),
  password: z.string().min(8, "يجب ألا تقل كلمة المرور عن 8 أحرف"),
  phone: z.string().min(10, "يجب ألا يقل رقم الهاتف عن 10 أرقام"),
  companyName: z.string().min(2, "يجب ألا يقل اسم الشركة عن حرفين"),
  description: z.string().optional(),
  commercialRecord: z.string().optional(),
  taxId: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  governorate: z.string().optional(),
});

type CreateFactoryFormData = z.infer<typeof createFactorySchema>;

export default function NewCabinManufacturerPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateFactoryFormData>({
    resolver: zodResolver(createFactorySchema),
  });

  const onSubmit = async (data: CreateFactoryFormData) => {
    setError(null);
    setLoading(true);
    try {
      await apiClient.createCabinManufacturer(data);
      toast.success("تم إنشاء مصنع الكبائن");
      router.push("/dashboard/cabin-manufacturers");
    } catch (err: any) {
      // Validation failures come back as an array of field messages.
      const raw = err?.response?.data?.message;
      const message = Array.isArray(raw)
        ? raw.join(", ")
        : raw || "تعذر إنشاء مصنع الكبائن. يرجى المحاولة مرة أخرى.";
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
          <Link href="/dashboard/cabin-manufacturers">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            مصنع كبائن جديد
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            إنشاء حساب المصنع وبيانات شركته
          </p>
        </div>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>بيانات المصنع</CardTitle>
          <CardDescription>
            يستخدم المالك هذا البريد وكلمة المرور للدخول إلى بوابة الموردين
          </CardDescription>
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
                <Label htmlFor="name">اسم المالك *</Label>
                <Input id="name" {...register("name")} placeholder="أحمد محمد" />
                {errors.name && (
                  <p className="text-sm text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">البريد الإلكتروني *</Label>
                <Input
                  id="email"
                  type="email"
                  {...register("email")}
                  placeholder="factory@example.com"
                />
                {errors.email && (
                  <p className="text-sm text-destructive">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">رقم الهاتف *</Label>
                <Input id="phone" {...register("phone")} placeholder="01000000000" />
                {errors.phone && (
                  <p className="text-sm text-destructive">{errors.phone.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">كلمة المرور *</Label>
                <Input id="password" type="password" {...register("password")} />
                {errors.password && (
                  <p className="text-sm text-destructive">{errors.password.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="companyName">اسم الشركة *</Label>
              <Input
                id="companyName"
                {...register("companyName")}
                placeholder="مصنع الكبائن"
              />
              {errors.companyName && (
                <p className="text-sm text-destructive">
                  {errors.companyName.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">الوصف</Label>
              <Textarea id="description" rows={3} {...register("description")} />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="commercialRecord">السجل التجاري</Label>
                <Input id="commercialRecord" {...register("commercialRecord")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="taxId">الرقم الضريبي</Label>
                <Input id="taxId" {...register("taxId")} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">العنوان</Label>
              <Input id="address" {...register("address")} />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="city">المدينة</Label>
                <Input id="city" {...register("city")} placeholder="القاهرة" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="governorate">المحافظة</Label>
                <Input id="governorate" {...register("governorate")} placeholder="القاهرة" />
              </div>
            </div>

            <p className="text-sm text-muted-foreground">
              يُعد المصنع خاماته وأرضياته وأنواع الأبواب والأسعار من بوابة الموردين. يظل مخفيًا عن العملاء حتى يتم توثيقه وإضافة أسعاره.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" type="button" asChild>
                <Link href="/dashboard/cabin-manufacturers">إلغاء</Link>
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? <ButtonLoading /> : "إنشاء المصنع"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
