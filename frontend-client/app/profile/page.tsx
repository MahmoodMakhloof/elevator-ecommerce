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
import { LoyaltyCard } from "@/components/loyalty/LoyaltyCard";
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
  Building2,
  MapPin,
  SlidersHorizontal,
  Check,
} from "lucide-react";

export default function ProfilePage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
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

  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString(isAr ? "ar-EG" : "en-GB")
    : "—";

  const navItems: { id: string; label: string; icon: typeof UserIcon }[] = [
    { id: "personal", label: t.profile.personalInfo, icon: UserIcon },
    { id: "company", label: isAr ? "الشركة" : "Company", icon: Building2 },
    { id: "addresses", label: t.profile.addresses, icon: MapPin },
    { id: "security", label: isAr ? "الأمان" : "Security", icon: Lock },
    { id: "preferences", label: t.profile.preferences, icon: SlidersHorizontal },
  ];

  return (
    <PageContainer>
      <div className="space-y-8">
        {/* Identity header */}
        <Card className="overflow-hidden">
          <div className="h-24 bg-engineered-grid bg-accent" />
          <CardContent className="p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="-mt-16 flex size-24 shrink-0 items-center justify-center rounded-full border-4 border-card bg-primary text-3xl font-semibold text-primary-foreground shadow-md">
                {initials || <UserIcon className="size-9" />}
              </div>
              <div className="flex-1">
                <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                  {user.name || (isAr ? "مستخدم" : "User")}
                </h1>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Mail className="size-3.5" />
                  {user.email}
                </p>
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

        {/* Montra Rewards — loyalty status */}
        <LoyaltyCard />

        <div className="grid gap-8 lg:grid-cols-[240px,1fr] lg:items-start">
          {/* Sidebar nav */}
          <nav className="lg:sticky lg:top-24">
            <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id} className="shrink-0">
                    <a
                      href={`#${item.id}`}
                      className="group flex items-center gap-2.5 rounded-md border border-transparent px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Icon className="size-4 shrink-0" />
                      <span className="whitespace-nowrap">{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>

            {/* Account summary chips */}
            <div className="mt-4 hidden space-y-3 rounded-md border border-border bg-surface p-4 lg:block">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    {isAr ? "الدور" : "Role"}
                  </p>
                  <p className="truncate text-sm font-semibold">{user.role}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 border-t border-border pt-3">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    {isAr ? "عضو منذ" : "Member since"}
                  </p>
                  <p className="truncate text-sm font-semibold">{memberSince}</p>
                </div>
              </div>
            </div>
          </nav>

          {/* Sectioned content */}
          <div className="space-y-6">
            {/* Personal details */}
            <Card id="personal" className="scroll-mt-24">
              <CardHeader className="border-b border-border">
                <CardTitle className="flex items-center gap-2">
                  <UserIcon className="size-4 text-muted-foreground" />
                  {t.profile.personalInfo}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {isAr
                    ? "حدّث بياناتك الأساسية وتفاصيل التواصل."
                    : "Update your basic identity and contact details."}
                </p>
              </CardHeader>
              <CardContent className="pt-6">
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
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
                        placeholder={isAr ? "اسمك الكامل" : "Your full name"}
                      />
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
                        placeholder={isAr ? "رقم هاتفك" : "Your phone number"}
                      />
                    </div>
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
                      {isAr
                        ? "لا يمكن تغيير البريد الإلكتروني."
                        : "Email address can't be changed."}
                    </p>
                  </div>

                  <div className="flex justify-end border-t border-border pt-5">
                    <Button type="submit" variant="electric" disabled={loading}>
                      {loading ? t.profile.updating : t.common.save}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Company */}
            <Card id="company" className="scroll-mt-24">
              <CardHeader className="border-b border-border">
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="size-4 text-muted-foreground" />
                  {isAr ? "بيانات الشركة" : "Company"}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {isAr
                    ? "ربط حسابك بمؤسستك لتسهيل الفوترة والطلبات."
                    : "Link your account to your organization for billing and orders."}
                </p>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="flex flex-col items-start gap-3 rounded-md bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                      <Building2 className="size-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">
                        {isAr ? "لا توجد شركة مرتبطة" : "No company linked"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {isAr
                          ? "تواصل مع الدعم لربط حساب مؤسستك."
                          : "Contact support to link your organization account."}
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" asChild className="shrink-0">
                    <a href="/support/new">{isAr ? "طلب الربط" : "Request link"}</a>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Addresses */}
            <Card id="addresses" className="scroll-mt-24">
              <CardHeader className="border-b border-border">
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="size-4 text-muted-foreground" />
                  {t.profile.addresses}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {isAr
                    ? "عناوين الشحن المحفوظة لطلباتك."
                    : "Saved shipping addresses for your orders."}
                </p>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-surface px-4 py-8 text-center">
                  <MapPin className="size-6 text-muted-foreground" />
                  <p className="text-sm font-medium">
                    {isAr ? "لا توجد عناوين محفوظة" : "No saved addresses"}
                  </p>
                  <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                    {isAr
                      ? "ستظهر عناوينك هنا بعد إتمام أول طلب."
                      : "Your addresses will appear here after your first order."}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Security */}
            <Card id="security" className="scroll-mt-24">
              <CardHeader className="border-b border-border">
                <CardTitle className="flex items-center gap-2">
                  <Lock className="size-4 text-muted-foreground" />
                  {isAr ? "الأمان" : "Security"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-6">
                <div className="flex items-center justify-between gap-3 rounded-md bg-surface p-4">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="size-5 text-success" />
                    <div>
                      <p className="text-sm font-semibold">
                        {isAr ? "الحساب محمي" : "Account protected"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {isAr
                          ? "تواصل مع الدعم لأي تغييرات أمنية."
                          : "Contact support for any security changes."}
                      </p>
                    </div>
                  </div>
                  <Badge variant="success">
                    <Check className="size-3" />
                    {isAr ? "نشط" : "Active"}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* Preferences */}
            <Card id="preferences" className="scroll-mt-24">
              <CardHeader className="border-b border-border">
                <CardTitle className="flex items-center gap-2">
                  <SlidersHorizontal className="size-4 text-muted-foreground" />
                  {t.profile.preferences}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {isAr
                    ? "اللغة والمظهر يُداران من شريط التنقل العلوي."
                    : "Language and appearance are managed from the top navigation bar."}
                </p>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-md bg-surface p-4">
                    <SlidersHorizontal className="size-5 text-muted-foreground" />
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">
                        {isAr ? "اللغة" : "Language"}
                      </p>
                      <p className="text-sm font-semibold">
                        {isAr ? "العربية" : "English"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-md bg-surface p-4">
                    <CalendarDays className="size-5 text-muted-foreground" />
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">
                        {isAr ? "عضو منذ" : "Member since"}
                      </p>
                      <p className="text-sm font-semibold">{memberSince}</p>
                    </div>
                  </div>
                </div>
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
      <Skeleton className="h-48 rounded-md" />
      <div className="grid gap-8 lg:grid-cols-[240px,1fr]">
        <Skeleton className="h-72 rounded-md" />
        <div className="space-y-6">
          <Skeleton className="h-80 rounded-md" />
          <Skeleton className="h-40 rounded-md" />
        </div>
      </div>
    </div>
  );
}
