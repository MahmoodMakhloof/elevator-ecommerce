"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { findActiveItem, getNavItems, getSidebarGroups, type NavGroupKey } from "@/lib/nav/nav-config";
import { readStored, writeStored } from "@/lib/nav/storage";
import { useAuthStore } from "@/lib/store/auth.store";
import { useNavBadges } from "./use-nav-badges";

const NAV_KEY = "montra-admin-nav";
const isKeyList = (v: unknown): v is NavGroupKey[] => Array.isArray(v) && v.every((x) => typeof x === "string");

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { isSuperAdmin, staffRole } = useAuthStore();
  const superAdmin = isSuperAdmin();
  const role = staffRole();
  const groups = useMemo(() => getSidebarGroups(superAdmin, role), [superAdmin, role]);
  const active = findActiveItem(pathname, search, getNavItems(superAdmin, role));
  const { serviceActions, withdrawals } = useNavBadges();

  // Collapsed groups persist; the group holding the active page is always open.
  const [collapsed, setCollapsed] = useState<NavGroupKey[]>([]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- post-mount read keeps SSR and first client render identical
  useEffect(() => { setCollapsed(readStored(NAV_KEY, [], isKeyList)); }, []);
  const toggle = (key: NavGroupKey) => setCollapsed((prev) => {
    const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
    writeStored(NAV_KEY, next);
    return next;
  });

  return (
    <nav aria-label="القائمة الرئيسية" className="space-y-4 px-3 py-4">
      {groups.map(({ group, items }) => {
        const holdsActive = items.some((i) => i.key === active?.key);
        const open = holdsActive || !collapsed.includes(group.key);
        const listId = `nav-${group.key}`;
        return (
          <div key={group.key}>
            <button
              type="button"
              onClick={() => toggle(group.key)}
              aria-expanded={open}
              aria-controls={listId}
              className="flex w-full items-center justify-between rounded-md px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              {group.label}
              <ChevronDown className={cn("size-3.5 transition-transform", !open && "rtl:rotate-90 ltr:-rotate-90")} />
            </button>
            {open && (
              <ul id={listId} className="mt-1 space-y-0.5">
                {items.map((item) => {
                  const isActive = item.key === active?.key;
                  const Icon = item.icon;
                  const count = item.badge === "serviceActions" ? serviceActions : item.badge === "withdrawals" ? withdrawals : 0;
                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-accent text-accent-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <Icon className={cn("size-4 shrink-0", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                        <span className="truncate">{item.label}</span>
                        {count > 0 && (
                          <span className="ms-auto rounded-full bg-warning px-1.5 text-[11px] font-bold leading-5 text-warning-foreground numeric">
                            {count > 99 ? "99+" : count}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}
