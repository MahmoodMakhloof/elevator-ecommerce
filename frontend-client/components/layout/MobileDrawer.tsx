"use client";

import { useEffect, useRef, type RefObject } from "react";
import { usePilot } from "@/components/providers/site-config-provider";
import { isHrefOpen } from "@/lib/pilot";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  BadgeCheck,
  Boxes,
  Building2,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Compass,
  FileText,
  Gift,
  Heart,
  Home,
  LayoutGrid,
  LogOut,
  Moon,
  Package,
  Phone,
  Sun,
  Wallet,
  Wrench,
  X,
  type LucideIcon,
  LayoutDashboard,
  Zap,
  Bell,
  Gavel,
  ListChecks,
  MessageCircleQuestion,
} from "lucide-react";
import { PendingCount } from "@/components/v10/PendingAnswers";
import { Button } from "@/components/ui/button";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";

interface NavLink {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown before the chevron (a count badge). */
  badge?: React.ReactNode;
}

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Focus goes back here on close, so keyboard users land where they started. */
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  user: User | null;
  sessionState: string;
  onLogout: () => void;
  isActive: (href: string) => boolean;
  companyLinks: NavLink[];
  salesPhone?: string;
}

/**
 * Phone and tablet navigation: a full-screen sheet that slides in from the
 * side the menu button sits on (the inline end) and opens with the same
 * bar as the site header, so it reads as part of the page rather than a
 * floating panel. Laid out with logical properties only, so one markup
 * serves both directions.
 *
 * Top to bottom: account → services → my account → browse → company, with
 * call sales, language and theme pinned at the foot. No search: the header
 * already owns it.
 *
 * Portaled to <body> (the header's backdrop-filter would otherwise trap the
 * fixed overlay), so the caller must only render it after mount.
 */
export function MobileDrawer({
  open,
  onClose,
  returnFocusRef,
  user,
  sessionState,
  onLogout,
  isActive,
  companyLinks,
  salesPhone,
}: MobileDrawerProps) {
  const { t, locale, setLocale } = useI18n();
  const pilot = usePilot();
  const { toggle: toggleTheme, isDark } = useTheme();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const isRtl = locale === "ar";

  // Lock the page behind the drawer, close on Escape, keep Tab inside the
  // panel, and hand focus back to the menu button afterwards.
  useEffect(() => {
    if (!open) return;
    const returnTo = returnFocusRef.current;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      returnTo?.focus();
    };
  }, [open, onClose, returnFocusRef]);

  const services: NavLink[] = [
    { href: "/need", label: t.needs.nav, icon: Compass },
    { href: "/market", label: L("اطلب قطعة واستلم عروض", "Request a part, get offers"), icon: Zap },
    { href: "/items", label: L("قطع غيار", "Spare parts"), icon: Package },
    { href: "/used", label: L("سوق المستعمل", "Used market"), icon: Package },
    // Open market for elevator work (owner decision, 2026-12-06): the offers
    // request first, then the directory of verified technicians/companies.
    { href: "/technicians/request", label: L("اطلب عروض فنيين وشركات", "Get offers from technicians"), icon: Wrench },
    { href: "/technicians", label: L("دليل الفنيين والشركات", "Technician directory"), icon: BadgeCheck },
    {
      href: "/services/installation",
      label: L("تركيب أسانسير", "Installation"),
      icon: Building2,
    },
    {
      href: "/services/maintenance",
      label: L("صيانة وإصلاح", "Maintenance & repair"),
      icon: Wrench,
    },
    { href: "/studio", label: L("استوديو الكبائن", "Cabin Studio"), icon: Boxes },
    // BOM tool (free, guests too) → «حوّلها لمناقصة»; tenders for any signed-in customer.
    { href: "/projects/tool", label: L("أداة قائمة المواد (مجانًا)", "Free bill-of-materials tool"), icon: ListChecks },
    { href: "/tenders", label: L("المناقصات", "Tenders"), icon: Gavel },
    {
      href: "/elevator-price-calculator",
      label: L("حاسبة سعر الأسانسير", "Price calculator"),
      icon: Calculator,
    },
  ];

  // The 2026-12 redesign's two extra doors: the free tools and the partners.
  const tools: NavLink[] = [
    { href: "/elevator-price-calculator", label: L("حاسبة سعر المصعد", "Elevator price calculator"), icon: Calculator },
    { href: "/projects/tool", label: L("المواصفات إلى قائمة مكوّنات", "Spec to bill of materials"), icon: ListChecks },
    { href: "/fault-codes", label: L("أكواد الأعطال", "Fault codes"), icon: Zap },
    { href: "/guides", label: L("أدلة الصيانة", "Maintenance guides"), icon: Compass },
  ];
  const partners: NavLink[] = [
    { href: "/join", label: L("انضم كتاجر أو مصنع كبائن", "Join as a trader or cabin factory"), icon: Package },
    { href: "/register", label: L("انضم كفني أو شركة", "Join as a technician or company"), icon: Wrench },
  ];
  const browse: NavLink[] = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/categories", label: t.nav.categories, icon: LayoutGrid },
    { href: "/rewards", label: t.loyalty.navLink, icon: Gift },
    ...(user
      ? []
      : [
          { href: "/favorites", label: t.nav.favorites, icon: Heart },
        ]),
  ];

  // «حسابي» used to list ~13 "my …" rows, mirroring the backend. Grouped by what
  // the customer is doing (W-09): orders (two hub rows), the rest of the activity
  // folded away, and the account itself. No destination was removed.
  const orderLinks: NavLink[] = user
    ? [
        { href: "/answers", label: L("بانتظار إجابتك", "Waiting for your answer"), icon: MessageCircleQuestion, badge: <PendingCount /> },
        { href: "/orders", label: L("طلبات الشراء", "Store orders"), icon: Package },
        { href: "/market/requests", label: L("طلبات عروض الأسعار", "Quote requests"), icon: Zap },
      ]
    : [];
  const moreActivity: NavLink[] = user
    ? [
        { href: "/projects", label: t.nav.projects, icon: FileText },
        { href: "/service-requests", label: L("طلبات الخدمة", "Service requests"), icon: ClipboardList },
        { href: "/maintenance", label: L("عقود الصيانة", "Maintenance contracts"), icon: ClipboardList },
        { href: "/technicians/jobs", label: L("طلبات الفنيين", "Technician requests"), icon: Wrench },
        { href: "/technicians/contracts", label: L("عقودي مع الفنيين والشركات", "My contracts with providers"), icon: ClipboardList },
        { href: "/tenders", label: L("مناقصاتي", "My tenders"), icon: Gavel },
        { href: "/used/mine", label: L("إعلاناتي في سوق المستعمل", "My used-market ads"), icon: Package },
      ]
    : [];
  const accountLinks: NavLink[] = user
    ? [
        { href: "/notifications", label: L("الإشعارات", "Notifications"), icon: Bell },
        { href: "/wallet", label: t.nav.wallet, icon: Wallet },
        { href: "/favorites", label: t.nav.favorites, icon: Heart },
        // PROVIDERS: verified technicians/companies manage jobs, profile and plan here.
        ...(user.serviceProviderId || (user.proType && user.proVerifiedAt)
          ? [{ href: "/provider", label: L("لوحة مقدّم الخدمة", "Provider dashboard"), icon: LayoutDashboard }]
          : // The phone header's one menu button replaced the account dropdown: keep its «become pro» entry.
            [{ href: "/profile/verification", label: L("سجّل كفني أو شركة", "Register as a technician or company"), icon: BadgeCheck }]),
      ]
    : [];
  const open_ = (links: NavLink[]) => links.filter((l) => isHrefOpen(pilot, l.href));
  const servicesOpen = open_(services);
  const moreOpen = open_(moreActivity);

  const initial = (user?.name || "U").trim().charAt(0).toUpperCase();

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={L("القائمة", "Menu")}
          dir={isRtl ? "rtl" : "ltr"}
          // Slides in from the side the menu button sits on (inline end).
          initial={{ x: isRtl ? "-100%" : "100%" }}
          animate={{ x: 0 }}
          exit={{ x: isRtl ? "-100%" : "100%" }}
          transition={{ type: "tween", duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
          className="fixed inset-0 z-[60] flex flex-col bg-background lg:hidden"
        >
          {/* Same bar as the site header: the mark at the inline start, close
              where the menu button was. */}
          <div className="shrink-0 border-b border-border">
            <div className="container mx-auto flex h-14 items-center justify-between px-3 sm:px-5">
              {/* The brand lockup (mark + outlined MONTRA wordmark), as in the header. */}
              <MontraLogo size="sm" />
              <span className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLocale(isRtl ? "en" : "ar")}
                aria-label={L("اللغة", "Language")}
                className="h-10 shrink-0 rounded-full bg-muted px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isRtl ? "English" : "العربية"}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? L("الوضع الفاتح", "Light mode") : L("الوضع الداكن", "Dark mode")}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isDark ? <Sun className="size-4.5 text-warning" /> : <Moon className="size-4.5" />}
              </button>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label={t.common.close}
                className="-me-2 grid h-10 w-10 place-items-center rounded-lg text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-5 w-5" />
              </button>
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain">
            <div className="container mx-auto max-w-xl px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5 sm:px-5">
              {/* account */}
              {sessionState === "unknown" ? (
                <div className="h-14 rounded-xl bg-muted/60" aria-hidden />
              ) : user ? (
                <Link
                  href="/profile"
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-border-strong"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text text-base font-bold">
                    {initial}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-foreground">
                      {user.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {L("حسابي", "My account")}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
                </Link>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    asChild
                    className="h-11 rounded-lg bg-electric font-semibold text-electric-foreground hover:bg-electric-hover"
                  >
                    <Link href="/login">{t.nav.login}</Link>
                  </Button>
                  <Button asChild variant="outline" className="h-11 rounded-lg font-semibold">
                    <Link href="/register">{t.nav.register}</Link>
                  </Button>
                </div>
              )}

              {orderLinks.length > 0 && (
                <>
                  <SectionLabel>{L("طلباتي", "My orders")}</SectionLabel>
                  <LinkGroup links={open_(orderLinks)} isActive={isActive} />
                  {moreOpen.length > 0 && (
                    <Fold label={L("طلبات ونشاط آخر", "More activity")} links={moreOpen} isActive={isActive} />
                  )}
                </>
              )}

              {accountLinks.length > 0 && (
                <>
                  <SectionLabel>{L("حسابي", "My account")}</SectionLabel>
                  <LinkGroup links={open_(accountLinks)} isActive={isActive} />
                </>
              )}

              <SectionLabel>{L("الخدمات", "Services")}</SectionLabel>
              <Fold label={L("كل الخدمات", "All services")} links={servicesOpen} isActive={isActive} />

              <SectionLabel>{L("تصفّح", "Browse")}</SectionLabel>
              <LinkGroup links={browse.filter((l) => isHrefOpen(pilot, l.href))} isActive={isActive} />

              <SectionLabel>{L("أدوات مجانية", "Free tools")}</SectionLabel>
              <LinkGroup links={tools.filter((l) => isHrefOpen(pilot, l.href))} isActive={isActive} />

              {!user && (
                <>
                  <SectionLabel>{L("للشركاء", "For partners")}</SectionLabel>
                  <LinkGroup links={partners.filter((l) => isHrefOpen(pilot, l.href))} isActive={isActive} />
                </>
              )}

              <SectionLabel>{t.nav.company}</SectionLabel>
              <LinkGroup links={companyLinks} isActive={isActive} />

              {user && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold text-destructive transition-colors hover:border-destructive/30 hover:bg-destructive/5"
                >
                  <LogOut className="size-4" />
                  {t.nav.logout}
                </button>
              )}
              {salesPhone ? (
                <a
                  href={`tel:${salesPhone.replace(/[^\d+]/g, "")}`}
                  aria-label={L("تواصل مع المبيعات", "Call sales")}
                  className="mt-6 flex min-h-12 items-center gap-3 rounded-xl bg-success-soft px-4 text-success transition-colors hover:bg-success-soft/70"
                >
                  <Phone className="size-5 shrink-0" />
                  <span className="flex-1 text-sm font-semibold">{L("تواصل مع المبيعات", "Call sales")}</span>
                  <span dir="ltr" className="text-sm font-bold tabular-nums">
                    {salesPhone}
                  </span>
                </a>
              ) : null}
            </div>
          </div>

        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 mt-6 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </p>
  );
}

/** A group folded into one row (a native <details>); open when it holds the current page. */
function Fold({
  label,
  links,
  isActive,
}: {
  label: string;
  links: NavLink[];
  isActive: (href: string) => boolean;
}) {
  const hasActive = links.some((l) => isActive(l.href));
  return (
    <details open={hasActive || undefined} className="group mt-2 overflow-hidden rounded-xl border border-border bg-card">
      <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-semibold text-foreground marker:hidden [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{label}</span>
        <span className="text-xs font-medium text-muted-foreground">{links.length}</span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border">
        <LinkGroup links={links} isActive={isActive} bare />
      </div>
    </details>
  );
}

/** An inset grouped list: one card, hairline-divided rows, a chevron per row. */
function LinkGroup({
  links,
  isActive,
  bare,
}: {
  links: NavLink[];
  isActive: (href: string) => boolean;
  /** Inside a Fold: no card border of its own. */
  bare?: boolean;
}) {
  return (
    <ul className={cn("divide-y divide-border overflow-hidden", !bare && "rounded-xl border border-border bg-card")}>
      {links.map((link) => {
        const Icon = link.icon;
        const active = isActive(link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 px-4 py-3 text-sm font-semibold transition-colors",
                active
                  ? "bg-electric/[0.07] text-foreground"
                  : "text-foreground hover:bg-muted/60",
              )}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-lg",
                  active
                    ? "bg-electric text-electric-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="flex-1">{link.label}</span>
              {link.badge}
              <ChevronRight className="size-4 text-muted-foreground/60 rtl:rotate-180" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
