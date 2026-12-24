"use client";

import { Suspense, useState } from "react";
import { NotificationAlerts } from "@/components/NotificationAlerts";
import { AdminGate } from "@/components/shell/AdminGate";
import { Sidebar } from "@/components/shell/Sidebar";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { MobileNav } from "@/components/shell/MobileNav";
import { PageTabs } from "@/components/shell/PageTabs";
import { Topbar } from "@/components/shell/Topbar";
import { SkipLink } from "@/components/shell/SkipLink";
import { NavBadgesProvider } from "@/components/shell/use-nav-badges";
import { TooltipProvider } from "@/components/ui/tooltip";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  return (
    <AdminGate>
      <TooltipProvider>
        <NavBadgesProvider>
          <SkipLink />
          <NotificationAlerts />
          <div className="flex min-h-dvh bg-background">
            <Sidebar />
            <MobileNav open={menuOpen} onOpenChange={setMenuOpen} />
            <Suspense>
              <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
            </Suspense>
            <div className="flex min-w-0 flex-1 flex-col">
              <Topbar onOpenMenu={() => setMenuOpen(true)} onOpenPalette={() => setPaletteOpen(true)} />
              <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
                <PageTabs />
                {children}
              </main>
            </div>
          </div>
        </NavBadgesProvider>
      </TooltipProvider>
    </AdminGate>
  );
}
