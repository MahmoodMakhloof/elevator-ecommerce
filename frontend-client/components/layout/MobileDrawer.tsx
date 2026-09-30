"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Boxes,
  Building2,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  Gift,
  Heart,
  Home,
  Info,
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
} from "lucide-react";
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
 * Phone navigation drawer. Slides in from the side the menu button sits on
 * (the inline end: right in LTR, left in RTL) and is laid out with logical
 * properties only, so one markup serves both directions.
 *
 * Top to bottom: account → the four services as tiles → my work → browse →
 * company (collapsed) → call sales, language and theme pinned at the foot.
 * No search: the home hero and the catalog page already own search on phones.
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
  const { toggle: toggleTheme, isDark } = useTheme();
  const [companyOpen, setCompanyOpen] = useState(false);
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

  const services: (NavLink & { hint: string })[] = [
    {
      href: "/items",
      label: L("قطع غيار", "Spare parts"),
      hint: L("كل قطع الأسانسير", "Every lift part"),
      icon: Package,
    },
    {
      href: "/services/installation",
      label: L("تركيب أسانسير", "Installation"),
      hint: L("من المعاينة للتسليم", "Survey to handover"),
      icon: Building2,
    },
    {
      href: "/services/maintenance",
      label: L("صيانة وإصلاح", "Maintenance"),
      hint: L("أعطال وعقود صيانة", "Repairs and contracts"),
      icon: Wrench,
    },
    {
      href: "/studio",
      label: L("استوديو الكبائن", "Cabin Studio"),
      hint: L("صمّم كابينتك 3D", "Design your cabin in 3D"),
      icon: Boxes,
    },
    {
      href: "/elevator-price-calculator",
      label: L("حاسبة سعر الأسانسير", "Price calculator"),
      hint: L("اعرف التكلفة التقريبية في دقيقة", "An estimate in a minute"),
      icon: Calculator,
    },
  ];

  const browse: NavLink[] = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/categories", label: t.nav.categories, icon: LayoutGrid },
    { href: "/rewards", label: t.loyalty.navLink, icon: Gift },
    ...(user
      ? []
      : [{ href: "/favorites", label: t.nav.favorites, icon: Heart }]),
  ];

  const myWork: NavLink[] = user
    ? [
        { href: "/orders", label: t.nav.orders, icon: Package },
        { href: "/projects", label: t.nav.projects, icon: FileText },
        {
          href: "/service-requests",
          label: L("طلبات الخدمة", "Service requests"),
          icon: ClipboardList,
        },
        {
          href: "/maintenance",
          label: L("عقود الصيانة", "Maintenance contracts"),
          icon: ClipboardList,
        },
        { href: "/wallet", label: t.nav.wallet, icon: Wallet },
        { href: "/favorites", label: t.nav.favorites, icon: Heart },
      ]
    : [];

  const companyActive = companyLinks.some((l) => isActive(l.href));
  const companyExpanded = companyOpen || companyActive;
  const initial = (user?.name || "U").trim().charAt(0).toUpperCase();

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] md:hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <div
            className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={L("القائمة", "Menu")}
            dir={isRtl ? "rtl" : "ltr"}
            initial={{ x: isRtl ? "-100%" : "100%" }}
            animate={{ x: 0 }}
            exit={{ x: isRtl ? "-100%" : "100%" }}
            transition={{
              type: "tween",
              duration: 0.28,
              ease: [0.32, 0.72, 0, 1],
            }}
            className="absolute inset-y-0 end-0 flex w-[88%] max-w-sm flex-col bg-surface shadow-2xl"
          >
            {/* header */}
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-background px-4">
              <MontraLogo size="sm" />
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label={t.common.close}
                className="grid size-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-4">
              {/* account */}
              {sessionState === "unknown" ? (
                <div
                  className="h-[4.5rem] rounded-2xl bg-muted/60"
                  aria-hidden
                />
              ) : user ? (
                <Link
                  href="/profile"
                  className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-xs transition-colors hover:border-electric/30"
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-electric to-primary text-lg font-bold text-white ring-4 ring-electric/10">
                    {initial}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold text-foreground">
                      {user.name}
                    </span>
                    <span className="mt-0.5 block text-xs font-medium text-electric">
                      {L("حسابي", "My account")}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
                </Link>
              ) : (
                <div className="relative overflow-hidden rounded-2xl bg-[#0B1226] p-4 text-white">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -end-10 -top-10 size-32 rounded-full bg-electric/40 blur-2xl"
                  />
                  <p className="relative text-base font-bold">
                    {L("أهلاً بيك في مونترا", "Welcome to Montra")}
                  </p>
                  <p className="relative mt-1 text-xs leading-relaxed text-white/70">
                    {L(
                      "سجّل دخولك لمتابعة طلباتك ومشاريعك ونقاطك.",
                      "Sign in to track your orders, projects and points.",
                    )}
                  </p>
                  <div className="relative mt-4 grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      asChild
                      className="bg-white text-[#0B1226] hover:bg-white/90"
                    >
                      <Link href="/login">{t.nav.login}</Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      asChild
                      className="border border-white/20 text-white hover:bg-white/10 hover:text-white"
                    >
                      <Link href="/register">{t.nav.register}</Link>
                    </Button>
                  </div>
                </div>
              )}

              {/* services as tiles */}
              <SectionLabel>{L("خدماتنا", "Our services")}</SectionLabel>
              <div className="grid grid-cols-2 gap-2.5">
                {services.map((s, i) => {
                  const Icon = s.icon;
                  const active = isActive(s.href);
                  // An odd last tile takes the full row, laid out sideways.
                  const wide =
                    services.length % 2 === 1 && i === services.length - 1;
                  return (
                    <Link
                      key={s.href}
                      href={s.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex rounded-2xl border p-3.5 transition-colors",
                        wide ? "col-span-2 items-center gap-3" : "flex-col",
                        active
                          ? "border-electric/50 bg-electric/[0.07]"
                          : "border-border bg-card hover:border-electric/30",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-10 shrink-0 place-items-center rounded-xl",
                          active
                            ? "bg-electric text-electric-foreground"
                            : "bg-electric/10 text-electric",
                        )}
                      >
                        <Icon className="size-5" />
                      </span>
                      <span className={cn("flex flex-col", !wide && "mt-3")}>
                        <span className="text-sm font-bold leading-tight text-foreground">
                          {s.label}
                        </span>
                        <span className="mt-1 text-[11px] leading-snug text-muted-foreground">
                          {s.hint}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>

              {myWork.length > 0 && (
                <>
                  <SectionLabel>{L("أعمالي", "My work")}</SectionLabel>
                  <LinkGroup links={myWork} isActive={isActive} />
                </>
              )}

              <SectionLabel>{L("تصفّح", "Browse")}</SectionLabel>
              <LinkGroup links={browse} isActive={isActive} />

              {/* company — collapsed by default, it's the least-used group */}
              <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() => setCompanyOpen((v) => !v)}
                  aria-expanded={companyExpanded}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <Info className="size-4" />
                  </span>
                  <span className="flex-1 text-start">{t.nav.company}</span>
                  <ChevronDown
                    className={cn(
                      "size-4 text-muted-foreground transition-transform duration-200",
                      companyExpanded && "rotate-180",
                    )}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {companyExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden border-t border-border"
                    >
                      <LinkGroup
                        links={companyLinks}
                        isActive={isActive}
                        bare
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {user && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-3 text-sm font-semibold text-destructive transition-colors hover:border-destructive/30 hover:bg-destructive/5"
                >
                  <LogOut className="size-4" />
                  {t.nav.logout}
                </button>
              )}
            </div>

            {/* footer: preferences + phone */}
            <div className="shrink-0 space-y-3 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              {salesPhone ? (
                <a
                  href={`tel:${salesPhone.replace(/[^\d+]/g, "")}`}
                  className="flex items-center gap-3 rounded-xl border border-success/25 bg-success-soft px-3 py-2.5 transition-colors hover:border-success/50"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-success text-success-foreground">
                    <Phone className="size-4" />
                  </span>
                  <span className="flex-1 text-sm font-semibold text-foreground">
                    {L("كلّم المبيعات", "Call sales")}
                  </span>
                  <span
                    dir="ltr"
                    className="text-sm font-bold tabular-nums text-success"
                  >
                    {salesPhone}
                  </span>
                </a>
              ) : null}
              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label={L("اللغة", "Language")}
                  className="flex flex-1 rounded-xl bg-muted p-1"
                >
                  {(["ar", "en"] as const).map((lng) => (
                    <button
                      key={lng}
                      type="button"
                      onClick={() => setLocale(lng)}
                      aria-pressed={locale === lng}
                      className={cn(
                        "flex-1 rounded-lg py-1.5 text-sm font-semibold transition-colors",
                        locale === lng
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {lng === "ar" ? "العربية" : "English"}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={
                    isDark
                      ? L("الوضع الفاتح", "Light mode")
                      : L("الوضع الداكن", "Dark mode")
                  }
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isDark ? (
                    <Sun className="size-4.5 text-warning" />
                  ) : (
                    <Moon className="size-4.5" />
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 mt-6 px-1 text-xs font-bold text-muted-foreground">
      {children}
    </p>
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
  /** Rows only, for nesting inside another card. */
  bare?: boolean;
}) {
  return (
    <ul
      className={cn(
        "divide-y divide-border",
        !bare && "overflow-hidden rounded-2xl border border-border bg-card",
      )}
    >
      {links.map((link) => {
        const Icon = link.icon;
        const active = isActive(link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 px-3.5 py-3 text-sm font-semibold transition-colors",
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
              <ChevronRight className="size-4 text-muted-foreground/60 rtl:rotate-180" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
