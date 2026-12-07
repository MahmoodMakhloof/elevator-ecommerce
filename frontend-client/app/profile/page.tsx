"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, ChevronLeft } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/PageContainer";
import { LoyaltyCard } from "@/components/loyalty/LoyaltyCard";
import { WhatsAppLinkCard } from "@/components/whatsapp/WhatsAppLinkCard";
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard";
import { LinkPhoneCard } from "@/components/account/LinkPhoneCard";
import { VerifyEmailCard } from "@/components/account/VerifyEmailCard";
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
      <div className="space-y-5">
        {/* Identity header — avatar, name, contact + account meta */}
        <Card className="overflow-hidden">
          <div className="h-24 bg-engineered-grid bg-accent" />
          <CardContent className="p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="-mt-16 flex size-24 shrink-0 items-center justify-center rounded-full border-4 border-card bg-primary text-3xl font-semibold text-primary-foreground shadow-md">
                {initials || <UserIcon className="size-9" />}
              </div>
              <div className="flex-1">
                <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                  {user.name || (isAr ? "مستخدم" : "User")}
                </h1>
                <div className="mt-1.5 flex flex-col gap-1.5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:gap-4">
                  <span className="flex items-center gap-1.5">
                    <Mail className="size-3.5 shrink-0" />
                    <span dir="ltr">{user.email ?? user.loginPhone}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CalendarDays className="size-3.5 shrink-0" />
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

        {/* Verified technician / company: better prices from traders */}
        {user.role === "CUSTOMER" && (
          <Link
            href="/profile/verification"
            className="flex items-center justify-between gap-3 rounded-md border bg-card p-4 transition-colors hover:bg-muted/40"
          >
            <span className="flex items-center gap-3">
              <BadgeCheck className={cn("size-6", user.proType ? "text-success" : "text-muted-foreground")} />
              <span>
                <span className="block font-semibold">
                  {user.proType
                    ? user.proType === "COMPANY"
                      ? isAr ? "شركة موثّقة" : "Verified company"
                      : isAr ? "فني موثّق" : "Verified technician"
                    : isAr ? "فني أو شركة تركيب؟" : "Technician or installation company?"}
                </span>
                <span className="text-sm text-muted-foreground">
                  {user.proType
                    ? isAr ? "يظهر للتجار على طلباتك" : "Traders see it on your requests"
                    : isAr ? "وثّق حسابك ليعطيك التجار سعر المحترفين" : "Get verified so traders give you professional prices"}
                </span>
              </span>
            </span>
            <ChevronLeft className="size-5 text-muted-foreground ltr:rotate-180" />
          </Link>
        )}

        {/* Email-only accounts: prove a phone to sign in to the phone-only app */}
        <VerifyEmailCard />
        <LinkPhoneCard />

        {/* Montra Rewards — loyalty status */}
        <LoyaltyCard />

        {/* Wallet balance — links through to full history + top-up */}
        <WalletSummaryCard />

        {/* WhatsApp order follow-up — link by code, then ask the bot / get updates */}
        <WhatsAppLinkCard />

        {/* Personal information — the only editable section */}
        <Card>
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
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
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

        {/* Self-service account deletion (App Store / Google Play requirement) */}
        <DeleteAccountCard />

        <p className="text-center text-xs text-muted-foreground">
          <Link href="/privacy" className="hover:underline">{isAr ? "سياسة الخصوصية" : "Privacy policy"}</Link>
          {" · "}
          <Link href="/terms" className="hover:underline">{isAr ? "شروط الاستخدام" : "Terms of use"}</Link>
          {" · "}
          <Link href="/account/delete" className="hover:underline">{isAr ? "حذف الحساب" : "Account deletion"}</Link>
        </p>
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
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex size-12 shrink-0 items-center justify-center rounded-full",
              wallet.isInDebt
                ? "bg-destructive/10 text-destructive"
                : "bg-primary/10 text-primary"
            )}
          >
            <Wallet className="size-6" />
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {tw.balance}
            </p>
            <p
              className={cn(
                "text-2xl font-bold tabular-nums sm:text-3xl",
                wallet.isInDebt ? "text-destructive" : "text-foreground"
              )}
              dir="ltr"
            >
              {formatCurrency(wallet.balance)}
            </p>
            {wallet.isInDebt && (
              <p className="mt-1 text-sm font-medium text-destructive">{tw.inDebt}</p>
            )}
          </div>
        </div>
        <Button variant="outline" asChild className="shrink-0">
          <a href="/wallet" className="flex items-center gap-1.5">
            {tw.history}
            <ArrowRight className="size-4 rtl:rotate-180" />
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-48 rounded-md" />
      <Skeleton className="h-32 rounded-md" />
      <Skeleton className="h-24 rounded-md" />
      <Skeleton className="h-80 rounded-md" />
    </div>
  );
}
