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
import { WhatsAppLinkCard } from "@/components/whatsapp/WhatsAppLinkCard";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { formatCurrency, cn } from "@/lib/utils";
import { toast } from "react-hot-toast";
import {
  User as UserIcon,
  Mail,
  Phone,
  ShieldCheck,
  CalendarDays,
  Wallet,
  ArrowRight,
} from "lucide-react";

export default function ProfilePage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
  const { user, fetchUser, sessionState } = useAuthStore();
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
    // Wait for hydration
    if (!mounted) return;

    // If no user is loaded, try to fetch the current user from the cookie session
    if (!user) {
      // fetchUser never rejects; decide from the session state instead.
      if (sessionState === "anonymous") router.push("/login?redirect=/profile");
      else if (sessionState !== "authenticated") void fetchUser();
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
  }, [mounted, user, router, fetchUser, sessionState]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiClient.updateUserProfile({
        name: formData.name,
        phone: formData.phone,
      });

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

  if (!user) {
    // Redirect to login is in flight — show the skeleton instead of a blank page.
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

  return (
    <PageContainer>
      <div className="space-y-6 md:space-y-8">
        {/* Identity header — avatar, name, contact + account meta */}
        <Card className="overflow-hidden">
          <div className="h-20 bg-engineered-grid bg-accent md:h-24" />
          <CardContent className="p-5 md:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="-mt-14 flex size-20 shrink-0 items-center justify-center rounded-full border-4 border-card bg-primary text-h2 font-semibold text-primary-foreground shadow-md md:-mt-16 md:size-24">
                {initials || <UserIcon className="size-9" />}
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-h2 break-words text-foreground">
                  {user.name || (isAr ? "مستخدم" : "User")}
                </h1>
                <div className="mt-1.5 flex flex-col gap-1.5 text-small text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Mail className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate" dir="ltr">{user.email}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                    {isAr ? "عضو منذ" : "Member since"} {memberSince}
                  </span>
                </div>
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

        {/* Wallet balance — links through to full history + top-up */}
        <WalletSummaryCard />

        {/* WhatsApp order follow-up — link by code, then ask the bot / get updates */}
        <WhatsAppLinkCard />

        {/* Personal information — the only editable section */}
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-h3">
              <UserIcon className="size-4 text-muted-foreground" aria-hidden />
              {t.profile.personalInfo}
            </CardTitle>
            <p className="text-small text-muted-foreground">
              {isAr
                ? "حدّث بياناتك الأساسية وتفاصيل التواصل."
                : "Update your basic identity and contact details."}
            </p>
          </CardHeader>
          <CardContent className="p-5 pt-6 md:p-6">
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
                    autoComplete="name"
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
                    inputMode="tel"
                    autoComplete="tel"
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
                  dir="ltr"
                  className="bg-muted/40"
                />
                <p className="text-caption text-muted-foreground">
                  {isAr
                    ? "لا يمكن تغيير البريد الإلكتروني."
                    : "Email address can't be changed."}
                </p>
              </div>

              <div className="flex justify-end border-t border-border pt-5">
                <Button type="submit" size="touch" disabled={loading} className="w-full sm:w-auto">
                  {loading ? t.profile.updating : t.common.save}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}

interface WalletSummary {
  balance: number;
  currency: string;
  isInDebt: boolean;
}

function WalletSummaryCard() {
  const { t } = useI18n();
  const tw = t.wallet;
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    (apiClient.getWallet() as Promise<WalletSummary>)
      .then((data) => {
        if (active) setWallet(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <Skeleton className="h-24 rounded-md" />;
  }

  // Hide silently on error so the profile page never breaks.
  if (failed || !wallet) {
    return null;
  }

  return (
    <Card
      className={cn(
        "overflow-hidden",
        wallet.isInDebt
          ? "border-destructive/40 bg-destructive/5"
          : "border-primary/30 bg-primary/5"
      )}
    >
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex size-12 shrink-0 items-center justify-center rounded-full",
              wallet.isInDebt
                ? "bg-destructive-soft text-destructive"
                : "bg-accent text-accent-foreground"
            )}
          >
            <Wallet className="size-6" aria-hidden />
          </div>
          <div>
            <p className="text-small font-medium text-muted-foreground">
              {tw.balance}
            </p>
            <p
              className={cn(
                "text-h2 font-bold tabular-nums",
                wallet.isInDebt ? "text-destructive" : "text-foreground"
              )}
              dir="ltr"
            >
              {formatCurrency(wallet.balance)}
            </p>
            {wallet.isInDebt && (
              <p className="mt-1 text-small font-medium text-destructive">{tw.inDebt}</p>
            )}
          </div>
        </div>
        <Button variant="outline" size="touch" asChild className="w-full shrink-0 sm:w-auto">
          <a href="/wallet" className="flex items-center gap-1.5">
            {tw.history}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6 md:space-y-8">
      <Skeleton className="h-48 rounded-md" />
      <Skeleton className="h-32 rounded-md" />
      <Skeleton className="h-24 rounded-md" />
      <Skeleton className="h-80 rounded-md" />
    </div>
  );
}
