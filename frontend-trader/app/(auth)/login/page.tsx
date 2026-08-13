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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuthStore } from "@/lib/store/auth.store";
import { canUsePortal } from "@/lib/portal-access";
import { useI18n } from "@/lib/i18n";
import { ButtonLoading } from "@/components/ui/loading";
import { toast } from "react-hot-toast";

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading } = useAuthStore();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormData) => {
    setError(null);
    try {
      await login(data.email, data.password);

      const { user: loggedInUser } = useAuthStore.getState();

      // Cabin manufacturers belong here too. A bare `!== "TRADER"` signed them
      // straight back out after a successful login, which read as "wrong
      // password" from the outside.
      if (!canUsePortal(loggedInUser?.role)) {
        toast.error(t.auth.login.onlyTraders);
        useAuthStore.getState().logout();
        return;
      }

      const welcomeMsg = t.auth.login.loginSuccess.replace('{name}', loggedInUser?.name || 'User');
      toast.success(welcomeMsg);

      // login() already put the authenticated user in the store, which is not
      // persisted — a hard navigation would throw that state away and land on
      // /dashboard unauthenticated, bouncing straight back to /login.
      router.push("/dashboard");
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : t.auth.login.loginError;
      toast.error(errorMessage);
      setError(errorMessage);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-muted/20 via-background to-primary/5 py-12 px-4">
      <Card className="w-full max-w-md shadow-xl border-2">
        <CardHeader className="space-y-2 pb-4">
          <CardTitle className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {t.auth.login.title}
          </CardTitle>
          <CardDescription className="text-base">
            {t.auth.login.subtitle}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {error && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">{t.auth.login.email}</Label>
              <Input
                id="email"
                type="email"
                placeholder={t.auth.login.emailPlaceholder}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{t.auth.login.password}</Label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-primary hover:underline font-medium"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                placeholder={t.auth.login.passwordPlaceholder}
                {...register("password")}
              />
              {errors.password && (
                <p className="text-sm text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105"
              size="lg"
              disabled={isLoading}
            >
              {isLoading ? <ButtonLoading /> : t.auth.login.loginBtn}
            </Button>
          </form>

          {/* No self-signup: supplier and manufacturer accounts are created by
              an admin, so point people at that instead of a dead register link. */}
          <div className="mt-6 text-center text-sm text-muted-foreground">
            {t.auth.login.noAccount}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
