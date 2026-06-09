"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/PageContainer";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import {
  User as UserIcon,
  Mail,
  Phone,
  ShieldCheck,
  CalendarDays,
  Lock,
} from "lucide-react";

export default function ProfilePage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { user, fetchUser, token } = useAuthStore();
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
  });
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    // Wait for hydration from localStorage
    if (!mounted) return;

    // If no token, user is definitely not logged in
    if (!token) {
      router.push("/login?redirect=/profile");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        // If fetch fails, token is invalid, redirect to login
        router.push("/login?redirect=/profile");
      });
      return;
    }

    // User is logged in, set form data
    if (user) {
      setFormData({
        name: user.name || "",
        phone: user.phone || "",
        email: user.email || "",
      });
    }
  }, [mounted, user, token, router, fetchUser]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const API_BASE =
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";
      const response = await fetch(`${API_BASE}/auth/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: formData.name,
          phone: formData.phone,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to update profile");
      }

      // Fetch updated user data
      await fetchUser();
      toast.success(t.profile.profileUpdated);
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error(t.profile.updateError);
    } finally {
      setLoading(false);
    }
  };

  if (!mounted) {
    return (
      <PageContainer>
        <ProfileSkeleton />
      </PageContainer>
    );
  }

  if (!token) {
    return null; // Will redirect to login
  }

  if (!user) {
    return (
      <PageContainer>
        <ProfileSkeleton />
      </PageContainer>
    );
  }

  const initials = (user.name || user.email || "")
    .trim()
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <PageContainer>
      <div className="space-y-8">
        {/* Identity header */}
        <Card className="overflow-hidden">
          <div className="h-20 bg-engineered-grid bg-accent" />
          <CardContent className="p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="-mt-14 flex size-20 shrink-0 items-center justify-center rounded-full border-4 border-card bg-primary text-2xl font-semibold text-primary-foreground shadow-md">
                {initials || <UserIcon className="size-8" />}
              </div>
              <div className="flex-1">
                <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
                  {user.name || (locale === "ar" ? "مستخدم" : "User")}
                </h1>
                <p className="text-sm text-muted-foreground">{user.email}</p>
              </div>
              {user.role && (
                <Badge variant="secondary" className="self-start sm:self-auto">
                  <ShieldCheck className="size-3" />
                  {user.role}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[1fr,360px] lg:items-start">
          {/* Personal details */}
          <Card>
            <CardHeader>
              <CardTitle>{t.profile.personalInfo}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {locale === "ar"
                  ? "حدّث بياناتك الأساسية وتفاصيل التواصل."
                  : "Update your basic identity and contact details."}
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="name" className="flex items-center gap-1.5">
                    <UserIcon className="size-3.5 text-muted-foreground" />
                    {t.profile.name}
                  </Label>
                  <Input
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder={locale === "ar" ? "اسمك الكامل" : "Your full name"}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email" className="flex items-center gap-1.5">
                    <Mail className="size-3.5 text-muted-foreground" />
                    {t.profile.email}
                  </Label>
                  <Input
                    id="email"
                    name="email"
                    value={formData.email}
                    disabled
                    className="bg-muted/40"
                  />
                  <p className="text-xs text-muted-foreground">
                    {locale === "ar"
                      ? "لا يمكن تغيير البريد الإلكتروني."
                      : "Email address can't be changed."}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone" className="flex items-center gap-1.5">
                    <Phone className="size-3.5 text-muted-foreground" />
                    {t.profile.phone}
                  </Label>
                  <Input
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder={locale === "ar" ? "رقم هاتفك" : "Your phone number"}
                  />
                </div>

                <div className="flex justify-end border-t border-border pt-5">
                  <Button type="submit" disabled={loading}>
                    {loading ? t.profile.updating : t.common.save}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Account sidebar */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t.profile.accountSettings}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <ShieldCheck className="size-4" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {locale === "ar" ? "الدور" : "Role"}
                    </p>
                    <p className="font-semibold">{user.role}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 border-t border-border pt-4">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <CalendarDays className="size-4" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {locale === "ar" ? "عضو منذ" : "Member since"}
                    </p>
                    <p className="font-semibold">
                      {user.createdAt
                        ? new Date(user.createdAt).toLocaleDateString(
                            locale === "ar" ? "ar-EG" : "en-GB"
                          )
                        : "—"}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="size-4 text-muted-foreground" />
                  {locale === "ar" ? "الأمان" : "Security"}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                <p>
                  {locale === "ar"
                    ? "حسابك محمي. تواصل مع الدعم لأي تغييرات أمنية."
                    : "Your account is protected. Contact support for any security changes."}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-40 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[1fr,360px]">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}
