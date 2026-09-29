"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Boxes,
  Building2,
  ChevronDown,
  ClipboardList,
  FileText,
  Gift,
  Heart,
  LayoutGrid,
  LogOut,
  Moon,
  Package,
  Phone,
  Sun,
  UserRound,
  Wallet,
  Wrench,
  X,
  type LucideIcon,
  Calculator,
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
 * Top to bottom: account → the four services as tiles → browse → my work →
 * company (collapsed) → language/theme/phone. No search: the home hero and
 * the catalog page already own search on phones.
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

  const services: NavLink[] = [
    { href: "/items", label: L("قطع غيار", "Spare parts"), icon: Package },
    {
      href: "/services/installation",
      label: L("تركيب أسانسير", "Installation"),
      icon: Building2,
    },
    {
      href: "/services/maintenance",
      label: L("صيانة وإصلاح", "Maintenance"),
      icon: Wrench,
    },
    {
      href: "/elevator-price-calculator",
      label: L("حاسبة سعر الأسانسير", "Price calculator"),
      icon: Calculator,
    },
    {
      href: "/studio",
      label: L("استوديو الكبائن", "Cabin Studio"),
      icon: Boxes,
    },
  ];

  const browse: NavLink[] = [
    { href: "/", label: t.nav.home, icon: LayoutGrid },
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
            className="absolute inset-y-0 end-0 flex w-[88%] max-w-sm flex-col border-s border-border bg-background shadow-2xl"
          >
            {/* header */}
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
              <MontraLogo size="sm" />
              <Button
                ref={closeRef}
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label={t.common.close}
                className="-me-2 rounded-full"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-4">
              {/* account */}
              {sessionState === "unknown" ? (
                <div
                  className="h-[4.5rem] rounded-xl bg-muted/50"
                  aria-hidden
                />
              ) : user ? (
                <Link
                  href="/profile"
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-electric/10 text-base font-bold text-electric">
                    {(user.name || "U").charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {user.name}
                    </span>
                    <span
                      className="block truncate text-xs text-muted-foreground"
                      dir="ltr"
                    >
                      {user.email}
                    </span>
                  </span>
                  <UserRound className="h-4.5 w-4.5 shrink-0 text-muted-foreground" />
                </Link>
              ) : (
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-sm font-semibold text-foreground">
                    {L("أهلاً بيك في مونترا", "Welcome to Montra")}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {L(
                      "سجّل دخولك لمتابعة طلباتك ومشاريعك ونقاطك.",
                      "Sign in to track your orders, projects and points.",
                    )}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/login">{t.nav.login}</Link>
                    </Button>
                    <Button
                      size="sm"
                      asChild
                      className="bg-electric text-electric-foreground hover:bg-electric-hover"
                    >
                      <Link href="/register">{t.nav.register}</Link>
                    </Button>
                  </div>
                </div>
              )}

              {/* services as tiles */}
              <SectionLabel>{L("خدماتنا", "Our services")}</SectionLabel>
              <div className="grid grid-cols-2 gap-2">
                {services.map((s) => {
                  const Icon = s.icon;
                  const active = isActive(s.href);
                  return (
                    <Link
                      key={s.href}
                      href={s.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex flex-col gap-2.5 rounded-xl border p-3 transition-colors",
                        active
                          ? "border-electric/40 bg-electric/10"
                          : "border-border bg-card hover:border-electric/30 hover:bg-muted",
                      )}
                    >
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-electric/10 text-electric">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="text-sm font-semibold leading-tight text-foreground">
                        {s.label}
                      </span>
                    </Link>
                  );
                })}
              </div>

              <SectionLabel>{L("تصفّح", "Browse")}</SectionLabel>
              <LinkList links={browse} isActive={isActive} />

              {myWork.length > 0 && (
                <>
                  <SectionLabel>{L("أعمالي", "My work")}</SectionLabel>
                  <LinkList links={myWork} isActive={isActive} />
                </>
              )}

              {/* company — collapsed by default, it's the least-used group */}
              <div className="mt-5 border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => setCompanyOpen((v) => !v)}
                  aria-expanded={companyOpen || companyActive}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
                >
                  {t.nav.company}
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-muted-foreground transition-transform duration-200",
                      (companyOpen || companyActive) && "rotate-180",
                    )}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {(companyOpen || companyActive) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <LinkList
                        links={companyLinks}
                        isActive={isActive}
                        compact
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {user && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
                >
                  <LogOut className="h-4.5 w-4.5" />
                  {t.nav.logout}
                </button>
              )}
            </div>

            {/* footer: preferences + phone */}
            <div className="shrink-0 border-t border-border px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label={L("اللغة", "Language")}
                  className="flex flex-1 rounded-lg border border-border bg-surface p-0.5"
                >
                  {(["ar", "en"] as const).map((lng) => (
                    <button
                      key={lng}
                      type="button"
                      onClick={() => setLocale(lng)}
                      aria-pressed={locale === lng}
                      className={cn(
                        "flex-1 rounded-md py-1.5 text-sm font-semibold transition-colors",
                        locale === lng
                          ? "bg-accent text-accent-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {lng === "ar" ? "العربية" : "English"}
                    </button>
                  ))}
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={toggleTheme}
                  aria-label={
                    isDark
                      ? L("الوضع الفاتح", "Light mode")
                      : L("الوضع الداكن", "Dark mode")
                  }
                  className="shrink-0"
                >
                  {isDark ? (
                    <Sun className="h-4.5 w-4.5 text-warning" />
                  ) : (
                    <Moon className="h-4.5 w-4.5" />
                  )}
                </Button>
              </div>
              {salesPhone ? (
                <a
                  href={`tel:${salesPhone.replace(/[^\d+]/g, "")}`}
                  className="mt-3 flex items-center justify-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {L("كلّمنا", "Call us")}
                  <span dir="ltr">{salesPhone}</span>
                </a>
              ) : null}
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
    <p className="mb-2 mt-6 px-1 text-xs font-semibold text-muted-foreground">
      {children}
    </p>
  );
}

function LinkList({
  links,
  isActive,
  compact,
}: {
  links: NavLink[];
  isActive: (href: string) => boolean;
  compact?: boolean;
}) {
  return (
    <ul className="space-y-0.5">
      {links.map((link) => {
        const Icon = link.icon;
        const active = isActive(link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors",
                compact ? "py-2" : "py-2.5",
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-foreground hover:bg-muted",
              )}
            >
              {active && (
                <span
                  className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-electric"
                  aria-hidden
                />
              )}
              <Icon
                className={cn(
                  "h-4.5 w-4.5 shrink-0",
                  active ? "text-electric" : "text-muted-foreground",
                )}
              />
              {link.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
