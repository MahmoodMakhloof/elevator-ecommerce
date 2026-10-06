"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Heart,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Phone,
  Sun,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { useI18n } from "@/lib/i18n";
import { INTENT_TILES, MAIN_NAV, UTILITY_LINKS, isGroupActive, isLinkActive, pick, type IconKey, type NavGroup } from "@/lib/navigation/site-nav";
import { MEDIA, type MediaId } from "@/lib/media";
import { useTheme } from "@/lib/theme";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NAV_ICONS } from "./nav-icons";

/** Intent tile icon → its photo (lib/media). */
const INTENT_MEDIA: Partial<Record<IconKey, MediaId>> = {
  parts: "intent-parts",
  install: "intent-install",
  maintenance: "intent-maintenance",
  cabin: "intent-cabin",
  project: "contractors-site",
};

interface DrawerLink {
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
  salesPhone?: string;
}

/**
 * Phone and tablet navigation drawer (below `lg`, where the nav row is
 * hidden). Slides in from the side the menu button sits on (the inline end:
 * right in LTR, left in RTL) and is laid out with logical properties only,
 * so one markup serves both directions.
 *
 * Top to bottom (spec §3): profile → the five intent tiles (photo tiles
 * from lib/media; the odd fifth one spans the row) → the main nav
 * groups, collapsible → my account → help/about → call sales, language and
 * theme pinned at the foot. Everything comes from `lib/navigation/site-nav`.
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
  salesPhone,
}: MobileDrawerProps) {
  const pathname = usePathname() ?? "";
  const isActive = (href: string) => isLinkActive(href, pathname);
  const { t, locale, setLocale } = useI18n();
  const { toggle: toggleTheme, isDark } = useTheme();
  // `undefined` = not touched yet: the group of the current page starts open.
  const [openGroup, setOpenGroup] = useState<NavGroup["id"] | null | undefined>(undefined);
  // Every time the drawer opens, forget the last manual toggle so the current
  // page's group auto-expands again (adjusted during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpenGroup(undefined);
  }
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

  const account: DrawerLink[] = user
    ? [
        { href: "/account", label: L("نظرة عامة", "Overview"), icon: LayoutDashboard },
        { href: "/orders", label: L("طلباتي", "My orders"), icon: Package },
        { href: "/service-requests", label: L("خدماتي", "My services"), icon: ClipboardList },
        { href: "/wallet", label: t.nav.wallet, icon: Wallet },
        { href: "/favorites", label: t.nav.favorites, icon: Heart },
      ]
    : [];

  // Guests keep a way to their saved items (favourites work signed-out).
  const more: DrawerLink[] = [
    ...UTILITY_LINKS.map((l) => ({ href: l.href, label: pick(l.label, locale), icon: NAV_ICONS[l.icon] })),
    ...(user ? [] : [{ href: "/favorites", label: t.nav.favorites, icon: Heart }]),
  ];

  const groupActive = (g: NavGroup) => isGroupActive(g, pathname);
  const initial = (user?.name || "U").trim().charAt(0).toUpperCase();

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] lg:hidden"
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
            className="absolute inset-y-0 end-0 flex w-[88%] max-w-sm flex-col bg-background shadow-lg"
          >
            {/* header */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
              <MontraLogo size="sm" />
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label={t.common.close}
                className="-me-2.5 grid h-11 w-11 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-4">
              {/* 1 · profile */}
              {sessionState === "unknown" ? (
                <div className="h-18 rounded-md bg-muted/60" aria-hidden />
              ) : user ? (
                <Link
                  href="/profile"
                  className="flex items-center gap-3 rounded-md border border-border bg-card p-3 shadow-xs transition-colors hover:border-electric/30"
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-electric to-primary text-h3 font-bold text-primary-foreground ring-4 ring-electric/10">
                    {initial}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-bold text-foreground">
                      {user.name}
                    </span>
                    <span className="block text-caption font-medium text-electric">
                      {L("حسابي", "My account")}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180" />
                </Link>
              ) : (
                <div className="relative overflow-hidden rounded-md bg-navy p-4 text-navy-foreground">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -end-10 -top-10 h-32 w-32 rounded-full bg-electric/40 blur-2xl"
                  />
                  <p className="relative text-body font-bold">
                    {L("أهلاً بيك في مونترا", "Welcome to Montra")}
                  </p>
                  <p className="relative mt-1 text-caption text-navy-foreground/75">
                    {L(
                      "سجّل دخولك لمتابعة طلباتك ومشاريعك ونقاطك.",
                      "Sign in to track your orders, projects and points.",
                    )}
                  </p>
                  <div className="relative mt-4 grid grid-cols-2 gap-2">
                    <Button
                      size="touch"
                      asChild
                      className="bg-navy-foreground text-navy hover:bg-navy-foreground/90"
                    >
                      <Link href="/login">{t.nav.login}</Link>
                    </Button>
                    <Button
                      size="touch"
                      variant="ghost"
                      asChild
                      className="border border-navy-foreground/25 text-navy-foreground hover:bg-navy-foreground/10 hover:text-navy-foreground"
                    >
                      <Link href="/register">{t.nav.register}</Link>
                    </Button>
                  </div>
                </div>
              )}

              {/* 2 · intent tiles — what did you come for? */}
              <SectionLabel>{L("محتاج إيه؟", "What do you need?")}</SectionLabel>
              <div className="grid grid-cols-2 gap-2.5">
                {INTENT_TILES.map((tile, i) => {
                  const Icon = NAV_ICONS[tile.icon];
                  const active = isActive(tile.href);
                  const wide = INTENT_TILES.length % 2 === 1 && i === INTENT_TILES.length - 1;
                  const photo = INTENT_MEDIA[tile.icon];
                  return (
                    <Link
                      key={tile.href}
                      href={tile.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative isolate flex items-end overflow-hidden rounded-md bg-navy p-3 text-navy-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        wide ? "col-span-2 aspect-[16/6]" : "aspect-[16/10]",
                        active && "ring-2 ring-electric ring-offset-2 ring-offset-background",
                      )}
                    >
                      {photo ? (
                        // Decorative: the tile's label already names the destination.
                        <Image
                          src={MEDIA[photo].src}
                          alt=""
                          fill
                          sizes={wide ? "(min-width: 440px) 352px, 88vw" : "(min-width: 440px) 176px, 44vw"}
                          className="-z-20 object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      ) : null}
                      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-navy via-navy/55 to-navy/10" />
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            "grid h-7 w-7 shrink-0 place-items-center rounded",
                            active ? "bg-electric text-electric-foreground" : "bg-navy-foreground/15 text-navy-foreground",
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden />
                        </span>
                        <span className="text-small font-bold leading-tight text-navy-foreground">
                          {pick(tile.label, locale)}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>

              {/* 3 · main nav groups */}
              <SectionLabel>{L("تصفّح", "Browse")}</SectionLabel>
              <div className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                {MAIN_NAV.map((group) => {
                  const Icon = NAV_ICONS[group.links[0]?.icon ?? "cabin"];
                  const active = groupActive(group);
                  if (group.links.length === 0) {
                    return (
                      <Row
                        key={group.id}
                        href={group.href}
                        label={pick(group.label, locale)}
                        icon={Icon}
                        active={active}
                      />
                    );
                  }
                  const expanded = openGroup === undefined ? active : openGroup === group.id;
                  return (
                    <div key={group.id}>
                      <button
                        type="button"
                        onClick={() => setOpenGroup(expanded ? null : group.id)}
                        aria-expanded={expanded}
                        className={cn(
                          "flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-small font-semibold text-foreground transition-colors hover:bg-muted/60",
                          active && "bg-electric/5",
                        )}
                      >
                        <RowIcon icon={Icon} active={active} />
                        <span className="flex-1 text-start">{pick(group.label, locale)}</span>
                        <ChevronDown
                          aria-hidden
                          className={cn(
                            "h-4 w-4 text-muted-foreground transition-transform duration-200",
                            expanded && "rotate-180",
                          )}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {expanded && (
                          <motion.ul
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden border-t border-border bg-surface"
                          >
                            {group.links.map((link) => {
                              const active = isActive(link.href);
                              return (
                                <li key={link.href}>
                                  <Link
                                    href={link.href}
                                    aria-current={active ? "page" : undefined}
                                    className={cn(
                                      "flex min-h-11 items-center gap-2 py-2 pe-3.5 ps-14 text-small transition-colors",
                                      active
                                        ? "font-semibold text-electric"
                                        : "text-foreground/80 hover:bg-muted/60 hover:text-foreground",
                                    )}
                                  >
                                    <span className="flex-1">{pick(link.label, locale)}</span>
                                    <ChevronRight className="h-4 w-4 text-muted-foreground/60 rtl:rotate-180" />
                                  </Link>
                                </li>
                              );
                            })}
                          </motion.ul>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>

              {/* 4 · my account */}
              {account.length > 0 && (
                <>
                  <SectionLabel>{L("حسابي", "My account")}</SectionLabel>
                  <LinkGroup links={account} isActive={isActive} />
                </>
              )}

              {/* 5 · help & company */}
              <SectionLabel>{L("المساعدة", "Help")}</SectionLabel>
              <LinkGroup links={more} isActive={isActive} />

              {user && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-md border border-border bg-card px-3.5 py-3 text-small font-semibold text-destructive transition-colors hover:border-destructive/30 hover:bg-destructive/5"
                >
                  <LogOut className="h-4 w-4" />
                  {t.nav.logout}
                </button>
              )}
            </div>

            {/* 6 · footer: phone + preferences */}
            <div className="shrink-0 space-y-3 border-t border-border bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              {salesPhone ? (
                <a
                  href={`tel:${salesPhone.replace(/[^\d+]/g, "")}`}
                  className="flex min-h-12 items-center gap-3 rounded-md border border-success/25 bg-success-soft px-3 py-2 transition-colors hover:border-success/50"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-success text-success-foreground">
                    <Phone className="h-4 w-4" />
                  </span>
                  <span className="flex-1 text-small font-semibold text-foreground">
                    {L("كلّم المبيعات", "Call sales")}
                  </span>
                  <span dir="ltr" className="text-small font-bold tabular-nums text-success">
                    {salesPhone}
                  </span>
                </a>
              ) : null}
              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label={L("اللغة", "Language")}
                  className="flex flex-1 rounded-md bg-muted p-0.5"
                >
                  {(["ar", "en"] as const).map((lng) => (
                    <button
                      key={lng}
                      type="button"
                      onClick={() => setLocale(lng)}
                      aria-pressed={locale === lng}
                      className={cn(
                        "h-11 flex-1 rounded text-small font-semibold transition-colors",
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
                  aria-label={isDark ? L("الوضع الفاتح", "Light mode") : L("الوضع الداكن", "Dark mode")}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-muted text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isDark ? <Sun className="h-5 w-5 text-warning" /> : <Moon className="h-5 w-5" />}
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
  return <p className="mb-2 mt-6 px-1 text-caption font-bold text-muted-foreground">{children}</p>;
}

function RowIcon({ icon: Icon, active }: { icon: LucideIcon; active: boolean }) {
  return (
    <span
      className={cn(
        "grid h-8 w-8 shrink-0 place-items-center rounded",
        active ? "bg-electric text-electric-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}

function Row({
  href,
  label,
  icon,
  active,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-12 items-center gap-3 px-3.5 py-2 text-small font-semibold transition-colors",
        active ? "bg-electric/5 text-foreground" : "text-foreground hover:bg-muted/60",
      )}
    >
      <RowIcon icon={icon} active={active} />
      <span className="flex-1">{label}</span>
      <ChevronRight className="h-4 w-4 text-muted-foreground/60 rtl:rotate-180" />
    </Link>
  );
}

/** An inset grouped list: one card, hairline-divided rows, a chevron per row. */
function LinkGroup({ links, isActive }: { links: DrawerLink[]; isActive: (href: string) => boolean }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
      {links.map((link) => (
        <li key={link.href}>
          <Row href={link.href} label={link.label} icon={link.icon} active={isActive(link.href)} />
        </li>
      ))}
    </ul>
  );
}
