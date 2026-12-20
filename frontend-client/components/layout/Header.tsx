"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BadgeCheck,
  Boxes,
  Building2,
  ChevronDown,
  FileText,
  Gavel,
  LifeBuoy,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Sun,
  Newspaper,
  BookOpen,
  Package,
  Recycle,
  Search,
  ShoppingCart,
  UserRound,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MontraLogo, MontraMark } from "@/components/brand/MontraLogo";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore } from "@/lib/store/cart.store";
import { useMounted } from "@/lib/hooks/useMounted";
import { getCachedInitial } from "@/lib/home/session-hint";
import { useIsDesktop } from "@/lib/hooks/useMediaQuery";
import { useI18n } from "@/lib/i18n";
import { useV2 } from "@/lib/i18n/v2";
import { usePilot, useSiteConfig } from "@/components/providers/site-config-provider";
import { isHrefOpen } from "@/lib/pilot";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { cn } from "@/lib/utils";
import { HeaderSearch } from "./HeaderSearch";
import { MobileDrawer } from "./MobileDrawer";
import { PendingCount } from "@/components/v10/PendingAnswers";
import { useV10 } from "@/lib/i18n/v10";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useTheme } from "@/lib/theme";
import { SECTIONS, activeTab, isFocusRoute } from "./chrome";

const SECTION_ICONS: Record<(typeof SECTIONS)[number]["key"], LucideIcon> = {
  market: Zap,
  store: Package,
  technicians: Wrench,
  tenders: Gavel,
  used: Recycle,
  projects: ListChecks,
  studio: Boxes,
  pro: BadgeCheck,
};

/**
 * Customer-site header, v2 (docs/UX_IA.md §3).
 *
 * Desktop (lg+, 2026-12 redesign): one sticky white bar — logo · for guests the
 * site's big doors (الخدمات menu, الأدوات، الكتالوج، المستعمل، للشركاء), for a
 * signed-in user the app's tabs (الرئيسية، طلباتي، الإشعارات) + الخدمات ·
 * search · language · theme · cart · «اطلب عرض سعر» (guests) or حسابي.
 * The old utility strip is gone: contact lives in the footer and the help button.
 *
 * Phones and tablets: logo mark · search (as wide as possible) · cart · ONE
 * menu button: the avatar initial when signed in, ☰ for guests. It opens the
 * drawer, which holds the account links and the navigation (owner feedback
 * 2026-12-07: the separate avatar and ☰ buttons were merged). The tabs live
 * in the bottom bar (BottomNav). On the focused journeys (auth, the
 * open-market request and its offers) the page draws its own screen header
 * below lg, so this one steps aside there.
 */
/** Guest desktop links beside «الخدمات» (the 2026-12 redesign's big doors). */
const GUEST_LINKS = [
  { key: "tools", href: "/#tools", ar: "الأدوات", en: "Tools" },
  { key: "catalog", href: "/items", ar: "الكتالوج", en: "Catalogue" },
  { key: "used", href: "/used", ar: "المستعمل", en: "Used" },
  { key: "partners", href: "/#partners", ar: "للشركاء", en: "Partners" },
];

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, sessionState } = useAuthStore();
  const { items } = useCartStore();
  const { t } = useI18n();
  const c = useV2();
  const v10 = useV10();
  const salesPhone = useSiteConfig().contact.phonePrimary;
  const pilot = usePilot();
  const { toggle: toggleTheme, isDark } = useTheme();
  const mounted = useMounted();
  // Read after mount only: localStorage does not exist during SSR.
  const cachedInitial = mounted ? getCachedInitial() : null;
  // The account dropdown is desktop-only and the merged menu button phone-only;
  // only one of them is ever in the DOM (they share the account-menu test id).
  const isDesktop = useIsDesktop();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const focus = isFocusRoute(pathname);
  const tab = activeTab(pathname);

  // The drawer's collapsed "company" group.
  const companyLinks = [
    { href: "/blog", label: t.nav.blog, icon: Newspaper },
    { href: "/guides", label: c.footer.guides, icon: BookOpen },
    { href: "/how-it-works", label: t.nav.howItWorks, icon: FileText },
    { href: "/about", label: t.nav.about, icon: Building2 },
    { href: "/support", label: t.nav.support, icon: LifeBuoy },
  ];

  // Navigating closes the drawer (the "previous prop" pattern avoids a flash
  // of the old overlay on the new page that an effect would leave).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  // Raise the bar (shadow-2) only once content scrolls under it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // "/" focuses whichever search box is showing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      const wide = window.matchMedia("(min-width: 1280px)").matches;
      (wide ? desktopSearchRef : mobileSearchRef).current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const itemCount = mounted ? items.reduce((count, cartItem) => count + cartItem.quantity, 0) : 0;

  const handleLogout = async () => {
    const serverEnded = logout();
    router.push("/");
    if (!(await serverEnded)) toast.error(t.nav.logoutServerFailed);
  };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const firstName = (user?.name || "").trim().split(/\s+/)[0];
  const isPro = !!(user?.serviceProviderId || (user?.proType && user?.proVerifiedAt));

  const iconBtn =
    "focus-ring relative grid size-11 shrink-0 place-items-center rounded-md text-foreground transition-colors duration-200 hover:bg-muted";

  // Text-only tabs: the header row is capped at the 1400px container, and with
  // an icon on every tab the search box beside them was squeezed to nothing.
  const tabLink = (key: string, href: string, label: string) => {
    const active = tab === key;
    return (
      <Link
        key={key}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "focus-ring relative flex h-11 shrink-0 items-center gap-2 rounded-md px-3 text-[15px] transition-colors duration-200",
          "after:absolute after:inset-x-3 after:-bottom-[10px] after:h-0.5 after:rounded-full after:bg-action after:transition-opacity after:duration-200",
          active ? "font-semibold text-foreground after:opacity-100" : "font-medium text-text-subtle after:opacity-0 hover:text-foreground",
        )}
      >
        {label}
      </Link>
    );
  };

  const cartBadge = itemCount > 0 && (
    <span className="absolute -end-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-action px-1 text-xs font-semibold leading-none text-action-foreground ring-2 ring-card tabular">
      {itemCount > 99 ? "99+" : itemCount}
    </span>
  );

  const menuLink = (href: string, label: string) => (
    <DropdownMenuItem asChild className="min-h-11 px-3 text-sm">
      <Link href={href}>{label}</Link>
    </DropdownMenuItem>
  );

  const accountMenu = user ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="account-menu"
          className="focus-ring flex h-11 shrink-0 items-center gap-2 rounded-md px-1 text-start transition-colors duration-200 hover:bg-muted lg:pe-2"
        >
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-action-soft text-sm font-bold text-action-text">
            {(user.name || "M").trim().charAt(0).toUpperCase()}
          </span>
          {/* The accessible name is the visible label «حسابي» (label in name), on phones too. */}
          <span className="sr-only lg:hidden">{c.nav.account}</span>
          <span className="hidden items-center gap-1 text-sm font-semibold lg:flex">
            {c.nav.account}
            <ChevronDown aria-hidden className="size-4 text-muted-foreground" strokeWidth={1.75} />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className="w-64 rounded-lg p-0 shadow-3">
        {/* The menu is taller than short viewports; scroll inside it so «تسجيل الخروج» stays reachable. */}
        <div className="max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto overscroll-contain p-2">
        <DropdownMenuLabel className="flex flex-col gap-1 px-3 py-2 font-normal">
          <span className="flex items-center gap-2 text-[15px] font-semibold">
            {firstName ? c.nav.hi(firstName) : user.name}
            {isPro ? <StatusBadge tone="pro" size="sm">PRO</StatusBadge> : null}
          </span>
          <span className="truncate text-[13px] text-muted-foreground" dir="ltr">
            {user.email ?? user.loginPhone}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-11 px-3 text-sm">
          <Link href="/answers" data-testid="menu-pending-answers" className="flex items-center justify-between gap-2">
            {v10.answers.entry}
            <PendingCount />
          </Link>
        </DropdownMenuItem>
        {menuLink("/market/requests", c.market.myRequests)}
        {menuLink("/orders", t.nav.orders)}
        {menuLink("/projects", t.nav.projects)}
        {menuLink("/tenders", c.home.myTenders)}
        {menuLink("/technicians/jobs", c.sections.technicians[0])}
        {menuLink("/technicians/contracts", c.menu.contracts)}
        {menuLink("/service-requests", c.menu.serviceRequests)}
        {menuLink("/maintenance", c.menu.maintenance)}
        {menuLink("/used/mine", c.menu.usedAds)}
        <DropdownMenuSeparator />
        {menuLink("/notifications", c.nav.inbox)}
        {menuLink("/wallet", t.nav.wallet)}
        {menuLink("/favorites", t.nav.favorites)}
        {menuLink("/rewards", t.loyalty.navLink)}
        {menuLink("/profile", t.nav.profile)}
        {isPro ? menuLink("/provider", c.nav.providerAccount) : menuLink("/profile/verification", c.nav.becomePro)}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout} className="min-h-11 gap-2 px-3 text-sm text-destructive focus:text-destructive">
          <LogOut aria-hidden className="size-4" strokeWidth={1.75} />
          {c.nav.logout}
        </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : (
    <>
      <Link
        href="/login"
        aria-label={c.nav.login}
        className="focus-ring flex h-11 shrink-0 items-center gap-2 rounded-md px-1 transition-colors duration-200 hover:bg-muted lg:px-3"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-foreground lg:hidden">
          <UserRound aria-hidden className="size-5" strokeWidth={1.75} />
        </span>
        <span className="hidden text-sm font-semibold lg:inline">{c.nav.login}</span>
      </Link>
      <Link
        href="/register"
        className="focus-ring press hidden h-11 shrink-0 items-center rounded-full border border-border-strong bg-card px-4 text-sm font-semibold text-foreground hover:border-action hover:text-action-text lg:inline-flex"
      >
        {c.nav.register}
      </Link>
    </>
  );

  const sectionsMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="focus-ring flex h-11 shrink-0 items-center gap-2 rounded-md px-3 text-[15px] font-medium text-text-subtle transition-colors duration-200 hover:text-foreground data-[state=open]:text-foreground"
        >
          {c.nav.sections}
          <ChevronDown aria-hidden className="size-4" strokeWidth={1.75} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="grid w-[560px] grid-cols-2 gap-1 rounded-lg p-2 shadow-3">
        {SECTIONS.filter((s) => isHrefOpen(pilot, s.href)).map((s) => {
          const Icon = SECTION_ICONS[s.key];
          const [title, sub] = c.sections[s.key];
          return (
            <DropdownMenuItem key={s.key} asChild className="items-start gap-3 rounded-md p-3">
              <Link href={s.href}>
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
                  <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-[15px] font-semibold">{title}</span>
                  <span className="text-[13px] text-muted-foreground">{sub}</span>
                </span>
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <>
      <header
        data-v2
        className={cn(
          "sticky top-0 z-50 bg-card transition-shadow duration-200",
          scrolled ? "shadow-2" : "shadow-[0_1px_0_hsl(var(--border))]",
          focus && "max-lg:hidden",
        )}
      >
        <div className="container mx-auto px-3 sm:px-4 lg:px-8">
          <div className="flex h-14 items-center gap-2 lg:h-16 lg:gap-4">
            <Link href="/" aria-label={c.ar ? "مونترا" : "Montra"} className="focus-ring flex min-h-11 min-w-11 shrink-0 items-center rounded-md">
              <MontraMark className="h-6 md:hidden" />
              <MontraLogo size="sm" className="hidden md:inline-flex lg:hidden" />
              <MontraLogo size="md" className="hidden lg:inline-flex" />
            </Link>

            {/* Desktop: the five tabs of the app (حسابي is the menu at the end) + the sections. */}
            <nav aria-label={c.nav.mainNav} className="ms-2 hidden items-center gap-1 lg:flex xl:ms-4">
              {user ? (
                <>
                  {tabLink("home", "/", c.nav.home)}
                  {tabLink("orders", "/market/requests", c.nav.orders)}
                  {tabLink("inbox", "/notifications", c.nav.inbox)}
                  {sectionsMenu}
                </>
              ) : (
                <>
                  {sectionsMenu}
                  {GUEST_LINKS.filter((l) => isHrefOpen(pilot, l.href)).map((l) => tabLink(l.key, l.href, c.ar ? l.ar : l.en))}
                </>
              )}
            </nav>

            <HeaderSearch ref={mobileSearchRef} id="header-search-mobile" compact className="min-w-0 flex-1 lg:hidden" />
            <HeaderSearch ref={desktopSearchRef} className="ms-auto hidden min-w-[15rem] max-w-xl flex-1 xl:flex min-[1536px]:min-w-[20rem]" />
            {/* lg–xl: no room for the box beside the tabs; the catalogue search page instead. */}
            <Link href="/items" aria-label={c.nav.search} className={cn(iconBtn, "ms-auto hidden lg:grid xl:hidden")}>
              <Search aria-hidden className="size-[22px]" strokeWidth={1.75} />
            </Link>

            <div className="flex shrink-0 items-center gap-1">
              <LanguageSwitcher className="hidden h-11 rounded-md px-2 text-sm font-semibold lg:inline-flex" />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? (c.ar ? "الوضع الفاتح" : "Light mode") : c.ar ? "الوضع الداكن" : "Dark mode"}
                className={cn(iconBtn, "hidden lg:grid")}
              >
                {isDark ? <Sun aria-hidden className="size-5 text-warning" strokeWidth={1.75} /> : <Moon aria-hidden className="size-5" strokeWidth={1.75} />}
              </button>
              <Link href="/cart" aria-label={c.nav.cart} title={c.nav.cart} className={iconBtn}>
                <ShoppingCart aria-hidden className="size-[22px]" strokeWidth={1.75} />
                {cartBadge}
              </Link>

              {isDesktop ? (
                sessionState === "unknown" ? (
                  // Session not resolved yet: never flash "Login" at a signed-in
                  // customer. With a cached initial, show the account button's
                  // own shape (inert) so nothing shifts when /auth/me answers.
                  cachedInitial ? (
                    <span aria-hidden className="flex h-11 min-w-32 shrink-0 items-center gap-2 rounded-md px-1 lg:pe-2">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-action-soft text-sm font-bold text-action-text">
                        {cachedInitial}
                      </span>
                      <span className="flex items-center gap-1 text-sm font-semibold">
                        {c.nav.account}
                        <ChevronDown className="size-4 text-muted-foreground" strokeWidth={1.75} />
                      </span>
                    </span>
                  ) : (
                    <span className="inline-block h-11 w-32 rounded-md bg-muted/60" aria-hidden />
                  )
                ) : user ? (
                  accountMenu
                ) : (
                  <>
                    {accountMenu}
                    <Link
                      href="/market"
                      data-testid="header-quote-cta"
                      className="focus-ring press ms-1 hidden h-11 shrink-0 items-center rounded-full bg-action px-5 text-sm font-semibold text-action-foreground hover:bg-action-hover min-[1536px]:inline-flex"
                    >
                      {c.ar ? "اطلب عرض سعر" : "Request a quote"}
                    </Link>
                  </>
                )
              ) : (
                <>
                  <span className="hidden h-11 w-32 lg:inline-block" aria-hidden />
                  {/* Phones and tablets: one button for the account and the menu. */}
                  <button
                    type="button"
                    ref={menuButtonRef}
                    data-testid={user ? "account-menu" : "header-menu"}
                    aria-label={user ? c.nav.account : c.nav.menu}
                    aria-expanded={mobileOpen}
                    aria-haspopup="dialog"
                    onClick={() => setMobileOpen(true)}
                    className={cn(iconBtn, "-me-2 lg:hidden")}
                  >
                    {user ? (
                      <span aria-hidden className="grid size-9 place-items-center rounded-full bg-action-soft text-sm font-bold text-action-text">
                        {(user.name || "M").trim().charAt(0).toUpperCase()}
                      </span>
                    ) : (
                      <Menu aria-hidden className="size-[22px]" strokeWidth={1.75} />
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {mounted && (
        <MobileDrawer
          open={mobileOpen}
          onClose={closeMobile}
          returnFocusRef={menuButtonRef}
          user={user}
          sessionState={sessionState}
          onLogout={handleLogout}
          isActive={isActive}
          companyLinks={companyLinks}
          salesPhone={salesPhone}
        />
      )}
    </>
  );
}
