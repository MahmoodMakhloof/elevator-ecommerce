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
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { ButtonLoading } from "@/components/ui/loading";
import { toast } from "react-hot-toast";

const registerTraderSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  phone: z.string().min(10, "Phone number must be at least 10 characters"),
  companyName: z.string().min(2, "Company name must be at least 2 characters"),
  description: z.string().optional(),
  commercialRecord: z.string().optional(),
  taxId: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  governorate: z.string().optional(),
});

type RegisterTraderFormData = z.infer<typeof registerTraderSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { registerTrader, isLoading } = useAuthStore();
  const { t } = useI18n();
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
    try {
      await registerTrader(data);
      toast.success(t.auth.register.registerSuccess);
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      const message =
        typeof err === "object" && err && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response
              ?.data?.message ?? t.auth.register.registerError
          : t.auth.register.registerError;
      toast.error(message);
      setError(message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-muted/20 via-background to-primary/5 py-12 px-4">
      <Card className="w-full max-w-3xl shadow-xl border-2">
        <CardHeader className="space-y-2 pb-4 border-b">
          <CardTitle className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {t.auth.register.title}
          </CardTitle>
          <CardDescription className="text-base">
            {t.auth.register.subtitle}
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
                <Label htmlFor="name">{t.auth.register.name}</Label>
                <Input
                  id="name"
                  type="text"
                  placeholder={t.auth.register.namePlaceholder}
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-sm text-destructive">
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">{t.auth.register.email}</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={t.auth.register.emailPlaceholder}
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
                <Label htmlFor="phone">{t.auth.register.phone}</Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder={t.auth.register.phonePlaceholder}
                  {...register("phone")}
                />
                {errors.phone && (
                  <p className="text-sm text-destructive">
                    {errors.phone.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">{t.auth.register.password}</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder={t.auth.register.passwordPlaceholder}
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
              <Label htmlFor="companyName">{t.auth.register.companyName} *</Label>
              <Input
                id="companyName"
                type="text"
                placeholder={t.auth.register.companyNamePlaceholder}
                {...register("companyName")}
              />
              {errors.companyName && (
                <p className="text-sm text-destructive">
                  {errors.companyName.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">{t.auth.register.description}</Label>
              <Textarea
                id="description"
                placeholder={t.auth.register.descriptionPlaceholder}
                {...register("description")}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="commercialRecord">{t.auth.register.commercialRecord}</Label>
                <Input
                  id="commercialRecord"
                  type="text"
                  placeholder={t.auth.register.commercialRecordPlaceholder}
                  {...register("commercialRecord")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="taxId">{t.auth.register.taxId}</Label>
                <Input
                  id="taxId"
                  type="text"
                  placeholder={t.auth.register.taxIdPlaceholder}
                  {...register("taxId")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="address">{t.auth.register.address}</Label>
                <Input
                  id="address"
                  type="text"
                  placeholder={t.auth.register.addressPlaceholder}
                  {...register("address")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="city">{t.auth.register.city}</Label>
                <Input
                  id="city"
                  type="text"
                  placeholder={t.auth.register.cityPlaceholder}
                  {...register("city")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="governorate">{t.auth.register.governorate}</Label>
                <Input
                  id="governorate"
                  type="text"
                  placeholder={t.auth.register.governoratePlaceholder}
                  {...register("governorate")}
                />
              </div>
            </div>

            <Button
              type="submit"
              className="w-full shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105"
              disabled={isLoading}
              size="lg"
            >
              {isLoading ? <ButtonLoading /> : t.auth.register.registerBtn}
            </Button>
          </form>

          <div className="mt-6 pt-6 border-t text-center text-sm">
            <span className="text-muted-foreground">
              {t.auth.register.haveAccount}{" "}
            </span>
            <Link
              href="/login"
              className="text-primary font-semibold hover:underline transition-colors"
            >
              {t.auth.register.loginLink}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

