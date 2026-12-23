"use client";

/**
 * Mobile web bottom bar (docs/UX_IA.md §3, DESIGN_SYSTEM «الشريط السفلي»):
 * الرئيسية · طلباتي · «اطلب» · الرسائل · حسابي. The middle tab is the call
 * button: a 50px action circle raised 24px with a 4px white ring; it opens
 * «ماذا تحتاج؟». Hidden from lg up (the header carries the tabs) and on the
 * focused journeys and transactional pages (cart, checkout, product), which
 * own the bottom of the screen. «طلباتي» opens every kind of request in one list
 * (/requests), with a tab for each kind (components/layout/OrdersSwitch). «الرسائل» is the
 * app's tab of the same name: the assistant, support, then the notifications,
 * with how many of them are unread.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ClipboardList, Home, MessageCircle, Plus, UserRound } from "lucide-react";
import { useV2 } from "@/lib/i18n/v2";
import { useUnread } from "@/lib/store/unread.store";
import { cn } from "@/lib/utils";
import { UnreadBadge } from "./UnreadBadge";
import { activeTab, hidesBottomNav } from "./chrome";

export function BottomNav() {
  const pathname = usePathname();
  const c = useV2();
  const focus = hidesBottomNav(pathname);
  const on = activeTab(pathname);
  const unread = useUnread();

  // Pages pad their bottom by --bottom-nav-h; the focused journeys reset it.
  useEffect(() => {
    document.body.dataset.bottomNav = focus ? "off" : "on";
    return () => {
      document.body.dataset.bottomNav = "off";
    };
  }, [focus]);

  if (focus) return null;

  const tab = (key: "home" | "orders" | "inbox" | "account", href: string, label: string, Icon: typeof Home) => {
    const active = on === key;
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "focus-ring flex min-h-11 flex-col items-center justify-center gap-1 rounded-md text-xs",
          active ? "font-semibold text-action-text" : "font-medium text-text-subtle",
        )}
      >
        <span className="relative">
          <Icon aria-hidden className="size-6" strokeWidth={1.75} />
          {key === "inbox" ? <UnreadBadge count={unread} className="absolute -end-2.5 -top-1.5 ring-2 ring-card" /> : null}
        </span>
        {label}
      </Link>
    );
  };

  return (
    <nav
      data-v2
      aria-label={c.nav.mainNav}
      className="fixed inset-x-0 bottom-0 z-40 bg-card pb-[env(safe-area-inset-bottom)] shadow-2 lg:hidden"
    >
      <div className="mx-auto grid h-[68px] max-w-xl grid-cols-5 items-center px-2">
        {tab("home", "/", c.nav.home, Home)}
        {tab("orders", "/requests", c.nav.orders, ClipboardList)}
        <Link
          href="/need"
          aria-label={c.nav.callLabel}
          aria-current={on === "need" ? "page" : undefined}
          className={cn("focus-ring group flex flex-col items-center gap-1 rounded-md text-xs font-semibold", on === "need" ? "text-action-text" : "text-text-subtle")}
        >
          <span className="press -mt-6 grid size-[50px] place-items-center rounded-full bg-action text-action-foreground shadow-call group-active:scale-[.97]">
            <Plus aria-hidden className="size-6" strokeWidth={2} />
          </span>
          {c.nav.call}
        </Link>
        {tab("inbox", "/notifications", c.nav.inbox, MessageCircle)}
        {tab("account", "/profile", c.nav.account, UserRound)}
      </div>
    </nav>
  );
}
