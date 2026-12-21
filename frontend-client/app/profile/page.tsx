"use client";

/**
 * «حسابي» on the website (and, since 2026-12-21, the phone header's only account
 * entry — no drawer): an identity header, new request tiles, «طلباتي» (every
 * kind of request), one grouped list of account rows (verification, wallet, rewards, WhatsApp, phone link —
 * each opens its own page or sheet), the editable details with the single
 * primary «احفظ التعديلات», then account deletion and the legal links.
 * docs/DESIGN_PREMIUM.md: one hero, one primary, cards with shadow-1 only,
 * Latin digits, rows ≥ 64px.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  BadgeCheck, Bell, Boxes, Calculator, ChevronDown, Compass, FileText, Gavel, Gift, Heart, Languages, LayoutDashboard,
  ListChecks, Loader2, LifeBuoy, LogOut, MessageCircleQuestion, Moon, Package, Plug, Sun, Tag, Wallet, Wrench, Zap,
  type LucideIcon,
} from "lucide-react";
import { usePilot } from "@/components/providers/site-config-provider";
import { isHrefOpen } from "@/lib/pilot";
import { useTheme } from "@/lib/theme";
import { PendingCount } from "@/components/v10/PendingAnswers";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/PageContainer";
import { Avatar } from "@/components/v2/Avatar";
import { Price } from "@/components/v2/Price";
import { useLoyalty, useLoyaltyTierName } from "@/components/loyalty/LoyaltyCard";
import { WhatsAppLinkRow } from "@/components/whatsapp/WhatsAppLinkCard";
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard";
import { LinkPhoneRow } from "@/components/account/LinkPhoneCard";
import { AccountGroup, AccountRow } from "@/components/account/AccountRow";
import { VerifyEmailCard } from "@/components/account/VerifyEmailCard";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { useAccountCopy } from "@/lib/i18n/account";
import { apiClient, type DeclaredRole } from "@/lib/api/client";
import { useV10 } from "@/lib/i18n/v10";
import { rememberRole } from "@/lib/home/role";
import { toast } from "sonner";
import type { User } from "@/lib/types";

export default function ProfilePage() {
  const router = useRouter();
  const c = useAccountCopy();
  const { user, fetchUser, sessionState } = useAuthStore();
  const [formData, setFormData] = useState({ name: "", phone: "", email: "" });
  const [declaredRole, setDeclaredRole] = useState<DeclaredRole | null>(null);
  const v10 = useV10();
  const [saving, setSaving] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    if (!user) {
      // fetchUser never rejects; decide from the session state instead.
      if (sessionState === "anonymous") router.push("/login?redirect=/profile");
      else if (sessionState !== "authenticated") void fetchUser();
      return;
    }
    setFormData({ name: user.name || "", phone: user.phone || "", email: user.email || "" });
    setDeclaredRole(user.declaredRole ?? null);
  }, [mounted, user, router, fetchUser, sessionState]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.updateUserProfile({
        name: formData.name,
        phone: formData.phone,
        ...(declaredRole !== (user?.declaredRole ?? null) ? { declaredRole } : {}),
      });
      // The home follows declaredRole (v11); keep the device hint in step (null → OWNER).
      rememberRole(declaredRole ?? "OWNER");
      await fetchUser();
      toast.success(c.saved);
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error(c.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  if (!mounted || !user) {
    // Before hydration, or while the redirect to login is in flight.
    return (
      <PageContainer>
        <ProfileSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="mx-auto max-w-2xl space-y-6">
        <IdentityHeader user={user} />

        <NewRequestTiles />

        <MyRequestsGroup />

        {/* Email accounts: confirm the address before linking a phone */}
        <VerifyEmailCard />

        <AccountGroup title={c.groupAccount}>
          {user.role === "CUSTOMER" && (user.proType || user.declaredRole === "TECHNICIAN" || user.declaredRole === "COMPANY") && (
            <AccountRow
              href="/profile/verification"
              icon={BadgeCheck}
              tone={user.proType ? "success" : "neutral"}
              title={user.proType ? (user.proType === "COMPANY" ? c.verifiedCompany : c.verifiedTechnician) : c.verifyTitle}
              subtitle={user.proType ? c.verifiedSub : c.verifySub}
            />
          )}
          <AccountRow
            href="/answers"
            icon={MessageCircleQuestion}
            tone="action"
            title={v10.answers.entry}
            subtitle={v10.answers.intro}
            value={<PendingCount />}
            data-testid="profile-pending-answers"
          />
          <WalletRow />
          <RewardsRow />
          <HubRows />
          <WhatsAppLinkRow />
          <LinkPhoneRow />
        </AccountGroup>

        <section aria-labelledby="profile-details" className="space-y-2">
          <h2 id="profile-details" className="px-1 text-[13px] font-medium text-text-muted">
            {c.detailsTitle}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4 rounded-lg bg-card p-4 shadow-1 sm:p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">{c.nameLabel}</Label>
                <Input
                  id="name"
                  name="name"
                  autoComplete="name"
                  className="h-12"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder={c.namePlaceholder}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">{c.phoneLabel}</Label>
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  className="h-12 tabular-nums"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder={c.phonePlaceholder}
                />
              </div>
            </div>
            <fieldset className="m-0 space-y-2 border-0 p-0">
              <legend className="text-sm font-medium">
                {v10.role.title} <span className="font-normal text-text-muted">({v10.common.optional})</span>
              </legend>
              <p className="m-0 text-[13px] text-text-muted">{v10.role.hint}</p>
              <div role="radiogroup" aria-label={v10.role.title} data-testid="declared-role" className="flex flex-wrap gap-2 pt-1">
                {([null, "TECHNICIAN", "COMPANY", "OWNER"] as const).map((r) => {
                  const on = declaredRole === r;
                  return (
                    <button
                      key={r ?? "none"}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setDeclaredRole(r)}
                      className={
                        "focus-ring press min-h-11 rounded-md px-4 text-sm font-semibold " +
                        (on ? "border-2 border-action bg-action-soft text-action-text" : "border-[1.5px] border-border-strong bg-card text-foreground")
                      }
                    >
                      {r ? v10.role[r] : v10.role.none}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {formData.email ? (
              <div className="space-y-2">
                <Label htmlFor="email">{c.emailLabel}</Label>
                <Input id="email" name="email" dir="ltr" className="h-12 bg-muted/40" value={formData.email} disabled aria-describedby="email-locked" />
                <p id="email-locked" className="text-[13px] text-text-muted">
                  {c.emailLocked}
                </p>
              </div>
            ) : null}
            <div className="flex justify-end pt-2">
              <Button type="submit" variant="electric" size="lg" disabled={saving} className="w-full sm:w-auto">
                {saving && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
                {saving ? c.saving : c.save}
              </Button>
            </div>
          </form>
        </section>

        <BrowseGroup />

        <PreferencesGroup />

        {/* Developer-ish settings stay one tap away, not in the main list (W-30). */}
        <details className="group rounded-lg bg-card shadow-1 [&_summary::-webkit-details-marker]:hidden">
          <summary className="focus-ring flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 text-[15px] font-semibold">
            {c.advanced}
            <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" strokeWidth={1.75} />
          </summary>
          <div className="border-t border-divider">
            <AccountRow icon={Plug} title={c.linkedApps} subtitle={c.linkedAppsSub} href="/profile/linked-apps" />
          </div>
        </details>

        <LogoutButton />

        {/* Self-service account deletion (App Store / Google Play requirement) */}
        <DeleteAccountCard />

        <nav className="flex flex-wrap items-center justify-center gap-x-4 text-[13px] text-text-muted">
          <Link href="/privacy" className="focus-ring inline-flex min-h-11 items-center rounded hover:underline">
            {c.privacy}
          </Link>
          <Link href="/terms" className="focus-ring inline-flex min-h-11 items-center rounded hover:underline">
            {c.terms}
          </Link>
          <Link href="/account/delete" className="focus-ring inline-flex min-h-11 items-center rounded hover:underline">
            {c.deletion}
          </Link>
        </nav>
      </div>
    </PageContainer>
  );
}

function IdentityHeader({ user }: { user: User }) {
  const c = useAccountCopy();
  const name = user.name?.trim() || c.fallbackName;
  const phone = user.loginPhone || user.phone || "";
  const since = user.createdAt
    ? new Intl.DateTimeFormat(c.isAr ? "ar-EG-u-nu-latn" : "en-GB", { month: "long", year: "numeric" }).format(
        new Date(user.createdAt),
      )
    : null;
  const pro = user.proType ? (user.proType === "COMPANY" ? c.verifiedCompany : c.verifiedTechnician) : null;

  return (
    <header className="flex items-center gap-4 rounded-xl bg-card p-5 shadow-2">
      <Avatar name={name} size="lg" shape="round" />
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="truncate text-[22px] font-bold leading-[1.35]">{name}</h1>
        {phone ? (
          <p dir="ltr" className="text-[15px] tabular-nums text-text-muted [text-align:start]">
            {phone}
          </p>
        ) : user.email ? (
          <p dir="ltr" className="truncate text-[15px] text-text-muted [text-align:start]">
            {user.email}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {pro ? (
            <Badge variant="verified" className="rounded-xs">
              <BadgeCheck aria-hidden strokeWidth={1.75} />
              {pro}
            </Badge>
          ) : (
            <Badge variant="secondary" className="rounded-xs">
              {c.role[user.role] ?? c.role.CUSTOMER}
            </Badge>
          )}
          {since ? <span className="text-[13px] text-text-muted">{c.memberSince(since)}</span> : null}
        </div>
      </div>
    </header>
  );
}

interface WalletSummary {
  balance: number;
  currency?: string;
  isInDebt: boolean;
}

/**
 * Owner 2026-12-21: the phone drawer is gone; the header's avatar opens this page,
 * so it carries every account destination the drawer had: new request tiles,
 * «طلباتي» (every kind of request), the account rows, browse and tools,
 * language and theme, and log out. Sections closed in the pilot are left out.
 */
type HubLink = { href: string; ar: string; en: string; icon: LucideIcon; sub?: [string, string] };

function useHub() {
  const { locale } = useI18n();
  const pilot = usePilot();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const open = (links: HubLink[]) => links.filter((l) => isHrefOpen(pilot, l.href));
  return { L, open };
}

function NewRequestTiles() {
  const { L, open } = useHub();
  const tiles: HubLink[] = [
    { href: "/market", ar: "اطلب قطعة", en: "Ask for a part", icon: Zap },
    { href: "/technicians/request", ar: "اطلب فنيًّا أو شركة", en: "Technician or company", icon: Wrench },
    { href: "/tenders/new", ar: "اعمل مناقصة", en: "Start a tender", icon: Gavel },
    { href: "/studio", ar: "صمّم كابينة", en: "Design a cabin", icon: Boxes },
  ];
  return (
    <nav aria-label={L("طلب جديد", "New request")}>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
        {open(tiles).map(({ href, ar, en, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="focus-ring press flex h-full min-h-14 items-center gap-3 rounded-lg bg-card p-3 text-sm font-semibold shadow-1">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
                <Icon className="size-5" strokeWidth={1.75} />
              </span>
              {L(ar, en)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** «طلباتي»: every kind of request the customer makes, each opening its list. */
function MyRequestsGroup() {
  const { L, open } = useHub();
  const rows: HubLink[] = [
    { href: "/market/requests", ar: "طلبات عروض الأسعار", en: "Quote requests", icon: Zap, sub: ["قطع الغيار وعروض التجار", "Parts and traders' offers"] },
    { href: "/orders", ar: "المشتريات", en: "Store orders", icon: Package, sub: ["طلبات الشراء من المتجر", "What you bought in the store"] },
    { href: "/technicians/jobs", ar: "طلبات الفنيين والشركات", en: "Technician and company requests", icon: Wrench, sub: ["التركيب والصيانة والكشف", "Installation, maintenance, inspection"] },
    { href: "/tenders", ar: "المناقصات", en: "Tenders", icon: Gavel, sub: ["مناقصاتك وطلبات أسعار الكبائن", "Your tenders and cabin quote requests"] },
    { href: "/cabin-orders", ar: "الكبائن", en: "Cabins", icon: Boxes, sub: ["طلبات تصنيع الكبائن", "Cabin manufacturing orders"] },
    { href: "/technicians/contracts", ar: "عقود الصيانة", en: "Maintenance contracts", icon: FileText },
    { href: "/used/mine", ar: "إعلاناتي في سوق المستعمل", en: "My used-market ads", icon: Tag },
  ];
  return (
    <AccountGroup title={L("طلباتي", "My requests")}>
      {open(rows).map(({ href, ar, en, icon, sub }) => (
        <AccountRow key={href} href={href} icon={icon} tone="action" title={L(ar, en)} subtitle={sub ? L(sub[0], sub[1]) : undefined} />
      ))}
    </AccountGroup>
  );
}

/** The drawer's account rows that the account group did not have yet. */
function HubRows() {
  const { L } = useHub();
  const user = useAuthStore((s) => s.user);
  const provider = !!(user?.serviceProviderId || (user?.proType && user?.proVerifiedAt));
  return (
    <>
      <AccountRow href="/notifications" icon={Bell} title={L("الإشعارات", "Notifications")} />
      <AccountRow href="/favorites" icon={Heart} title={L("المفضلة", "Favorites")} />
      {provider ? <AccountRow href="/provider" icon={LayoutDashboard} tone="action" title={L("لوحة مقدّم الخدمة", "Provider dashboard")} /> : null}
    </>
  );
}

function BrowseGroup() {
  const { L, open } = useHub();
  const rows: HubLink[] = [
    { href: "/items", ar: "المتجر", en: "Store", icon: Package },
    { href: "/used", ar: "سوق المستعمل", en: "Used market", icon: Tag },
    { href: "/technicians", ar: "دليل الفنيين والشركات", en: "Technicians and companies", icon: BadgeCheck },
    { href: "/elevator-price-calculator", ar: "حاسبة سعر المصعد", en: "Elevator price calculator", icon: Calculator },
    { href: "/projects/tool", ar: "المواصفات إلى قائمة مكوّنات", en: "Spec to bill of materials", icon: ListChecks },
    { href: "/fault-codes", ar: "أكواد الأعطال", en: "Fault codes", icon: Zap },
    { href: "/guides", ar: "أدلة الصيانة", en: "Maintenance guides", icon: Compass },
    { href: "/support", ar: "الدعم", en: "Support", icon: LifeBuoy },
  ];
  return (
    <AccountGroup title={L("تصفّح وأدوات مجانية", "Browse and free tools")}>
      {open(rows).map(({ href, ar, en, icon }) => (
        <AccountRow key={href} href={href} icon={icon} title={L(ar, en)} />
      ))}
    </AccountGroup>
  );
}

function PreferencesGroup() {
  const { locale, setLocale } = useI18n();
  const { toggle, isDark } = useTheme();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  return (
    <AccountGroup title={L("التفضيلات", "Preferences")}>
      <AccountRow
        icon={Languages}
        title={L("اللغة", "Language")}
        value={<span className="text-sm font-semibold text-action-text">{locale === "ar" ? "English" : "العربية"}</span>}
        onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
      />
      <AccountRow
        icon={isDark ? Sun : Moon}
        title={isDark ? L("الوضع الفاتح", "Light mode") : L("الوضع الداكن", "Dark mode")}
        onClick={toggle}
      />
    </AccountGroup>
  );
}

function LogoutButton() {
  const { L } = useHub();
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const { t } = useI18n();
  const onLogout = async () => {
    const serverEnded = logout();
    router.push("/");
    if (!(await serverEnded)) toast.error(t.nav.logoutServerFailed);
  };
  return (
    <button
      type="button"
      onClick={onLogout}
      className="focus-ring press flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-card text-[15px] font-semibold text-destructive shadow-1"
    >
      <LogOut aria-hidden className="size-5" strokeWidth={1.75} />
      {L("تسجيل الخروج", "Log out")}
    </button>
  );
}

function WalletRow() {
  const c = useAccountCopy();
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let active = true;
    (apiClient.getWallet() as Promise<WalletSummary>)
      .then((data) => {
        if (!active) return;
        setWallet(data);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("failed");
      });
    return () => {
      active = false;
    };
  }, []);

  // The wallet page itself handles errors; here the row just drops the balance.
  return (
    <AccountRow
      href="/wallet"
      icon={Wallet}
      tone={wallet?.isInDebt ? "danger" : "neutral"}
      title={c.wallet}
      subtitle={wallet?.isInDebt ? <span className="text-destructive">{c.walletDebt}</span> : c.walletSub}
      value={
        state === "loading" ? (
          <Skeleton className="h-5 w-16 rounded-xs" />
        ) : wallet ? (
          <Price
            amount={wallet.balance}
            currency={wallet.currency || "EGP"}
            size="sm"
            className={wallet.isInDebt ? "text-destructive" : "text-foreground"}
          />
        ) : null
      }
      data-testid="profile-wallet-row"
    />
  );
}

function RewardsRow() {
  const c = useAccountCopy();
  const tierName = useLoyaltyTierName();
  const { profile } = useLoyalty();
  if (profile && !profile.enabled) return null;
  return (
    <AccountRow
      href="/rewards"
      icon={Gift}
      title={c.rewards}
      subtitle={profile ? c.rewardsSub(tierName(profile.tier), profile.discountPercent) : c.rewardsOff}
    />
  );
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-6" aria-busy="true">
      <div className="flex items-center gap-4 rounded-xl bg-card p-5 shadow-2">
        <Skeleton className="size-16 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-40 rounded-xs" />
          <Skeleton className="h-4 w-28 rounded-xs" />
        </div>
      </div>
      <div className="overflow-hidden rounded-lg bg-card shadow-1">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex min-h-16 items-center gap-3 border-t border-divider px-4 py-3 first:border-t-0">
            <Skeleton className="size-10 rounded-md" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-32 rounded-xs" />
              <Skeleton className="h-3 w-48 rounded-xs" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-64 rounded-lg" />
    </div>
  );
}
