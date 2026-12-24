"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { entryKeyOf, findActiveItem, getNavItems, getSidebarGroups, type NavGroupKey, type NavItem } from "@/lib/nav/nav-config";
import { waitingInMenu } from "@/lib/nav/waiting";
import { useAuthStore } from "@/lib/store/auth.store";
import { useNavBadges } from "./use-nav-badges";
import { WaitingCount } from "./WaitingCount";

/**
 * The menu. Groups are folded; the one holding the current page opens by
 * itself, and opening another folds it, so the whole list always fits. A folded
 * group still shows how much waits inside it.
 */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { isSuperAdmin, staffRole } = useAuthStore();
  const superAdmin = isSuperAdmin();
  const role = staffRole();
  const items = useMemo(() => getNavItems(superAdmin, role), [superAdmin, role]);
  const groups = useMemo(() => getSidebarGroups(superAdmin, role), [superAdmin, role]);
  const { waiting } = useNavBadges();
  const { byEntry, byGroup } = useMemo(() => waitingInMenu(waiting, items), [waiting, items]);

  const active = findActiveItem(pathname, search, items);
  const activeEntry = active && entryKeyOf(active);

  // What the user opened by hand holds until they move to another page.
  const [opened, setOpened] = useState<{ on: string; group: NavGroupKey | null }>({ on: "", group: null });
  const openGroup = opened.on === pathname ? opened.group : active?.group ?? null;

  const entry = (item: NavItem) => {
    const isActive = item.key === activeEntry;
    const Icon = item.icon;
    return (
      <li key={item.key}>
        <Link
          href={item.href}
          onClick={onNavigate}
          aria-current={isActive ? "page" : undefined}
          className={cn(
            "group flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Icon className={cn("size-4 shrink-0", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          <WaitingCount count={byEntry[item.key] ?? 0} />
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label="القائمة الرئيسية" className="space-y-1 px-3 py-4">
      {groups.map(({ group, items: entries }) => {
        // The first pages are always in view.
        if (group.key === "home") {
          return <ul key={group.key} className="mb-3 space-y-0.5 border-b border-border pb-3">{entries.map(entry)}</ul>;
        }
        const open = openGroup === group.key;
        const listId = `nav-${group.key}`;
        const Icon = group.icon;
        return (
          <div key={group.key}>
            <button
              type="button"
              onClick={() => setOpened({ on: pathname, group: open ? null : group.key })}
              aria-expanded={open}
              aria-controls={listId}
              className={cn(
                "flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold transition-colors hover:bg-muted",
                open || active?.group === group.key ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className={cn("size-[18px] shrink-0", active?.group === group.key && "text-primary")} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-start">{group.label}</span>
              {open ? null : <WaitingCount count={byGroup[group.key] ?? 0} />}
              <ChevronDown className={cn("size-4 shrink-0 transition-transform", !open && "rtl:rotate-90 ltr:-rotate-90")} aria-hidden="true" />
            </button>
            {open ? <ul id={listId} className="mb-2 ms-5 mt-1 space-y-0.5 border-s border-border ps-2">{entries.map(entry)}</ul> : null}
          </div>
        );
      })}
    </nav>
  );
}
