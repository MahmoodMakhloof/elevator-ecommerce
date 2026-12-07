"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CornerDownLeft } from "lucide-react";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from "@/components/ui/command";
import { NAV_GROUPS, findActiveItem, getNavItems, type NavItem } from "@/lib/nav/nav-config";
import { rankByQuery } from "@/lib/nav/arabic-search";
import { readStored, writeStored } from "@/lib/nav/storage";
import { RECENT_KEY, isStringList, pushRecent } from "@/lib/nav/recent";
import { useAuthStore } from "@/lib/store/auth.store";

const groupLabel = (k: NavItem["group"]) => NAV_GROUPS.find((g) => g.key === k)?.label ?? "";

/** Records the active nav page in the recent list on every navigation. */
export function useRecentTracking() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { isSuperAdmin, staffRole } = useAuthStore();
  useEffect(() => {
    const active = findActiveItem(pathname, search, getNavItems(isSuperAdmin(), staffRole()));
    if (!active) return;
    writeStored(RECENT_KEY, pushRecent(readStored(RECENT_KEY, [], isStringList), active.key));
  }, [pathname, search, isSuperAdmin, staffRole]);
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const { isSuperAdmin, staffRole, user } = useAuthStore();
  // `user` re-derives the list when the session (and so the role) changes.
  const items = useMemo(() => getNavItems(isSuperAdmin(), staffRole()), [isSuperAdmin, staffRole, user]);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);

  useRecentTracking();

  // Cmd/Ctrl+K anywhere; "/" when not typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement &&
        (e.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName));
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onOpenChange(!open); }
      else if (e.key === "/" && !typing && !open) { e.preventDefault(); onOpenChange(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Reset query + reload recents each time the palette opens (adjust state during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setQuery(""); setRecent(readStored(RECENT_KEY, [], isStringList)); }
  }

  const go = (href: string) => { onOpenChange(false); router.push(href); };

  const ranked = rankByQuery(items, query, (i) => [i.label, ...(i.keywords ?? []), groupLabel(i.group)]);
  const pages = ranked.filter((i) => i.kind === "page");
  const actions = ranked.filter((i) => i.kind === "action");
  const recentItems = query.trim() ? [] :
    recent.map((k) => items.find((i) => i.key === k)).filter((i): i is NavItem => !!i);

  // `prefix` keeps cmdk values unique when an item shows in both Recent and Pages.
  const row = (i: NavItem, prefix = "") => {
    const Icon = i.icon;
    return (
      <CommandItem key={prefix + i.key} value={prefix + i.key} onSelect={() => go(i.href)} className="gap-3">
        <Icon className="size-4 text-muted-foreground" />
        <span className="flex-1 truncate">{i.label}</span>
        <span className="text-xs text-muted-foreground">{groupLabel(i.group)}</span>
      </CommandItem>
    );
  };

  const searching = query.trim() !== "";
  const actionsGroup = actions.length > 0 && (
    <CommandGroup heading="إجراءات سريعة">{actions.map((i) => row(i))}</CommandGroup>
  );
  const pagesGroup = pages.length > 0 && (
    <CommandGroup heading="الصفحات">{pages.map((i) => row(i))}</CommandGroup>
  );

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="بحث سريع" shouldFilter={false}>
      {/* We rank ourselves (Arabic-normalised); cmdk's own filter is disabled. */}
      <CommandInput placeholder="ابحث عن صفحة أو إجراء…" value={query} onValueChange={setQuery} />
      <CommandList className="max-h-[60vh]">
        <CommandEmpty>لا توجد نتائج مطابقة.</CommandEmpty>
        {recentItems.length > 0 && (
          <>
            <CommandGroup heading="الأخيرة">{recentItems.map((i) => row(i, "recent-"))}</CommandGroup>
            <CommandSeparator />
          </>
        )}
        {/* Empty query: Recent → Quick actions → Pages. While searching, Pages
            lead so a matching page is not buried under generic actions. */}
        {!searching && actionsGroup}
        {pagesGroup}
        {searching && actionsGroup}
      </CommandList>
      <div className="flex items-center gap-3 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><CornerDownLeft className="size-3" /> فتح</span>
        <span><kbd dir="ltr">Esc</kbd> إغلاق</span>
      </div>
    </CommandDialog>
  );
}
