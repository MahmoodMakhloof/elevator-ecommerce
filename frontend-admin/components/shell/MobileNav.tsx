"use client";
import { Suspense } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SidebarBrand } from "./Sidebar";
import { SidebarNav } from "./SidebarNav";

export function MobileNav({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* The base DialogContent centres with a physical left offset; tailwind-merge does not let
          start-0 displace it, so the physical edge is reset and the logical one forced with !. */}
      <DialogContent
        showCloseButton={false}
        className="top-0 flex h-dvh max-h-dvh w-72 max-w-[85vw] flex-col gap-0 rounded-none border-0 border-e p-0 !translate-x-0 !translate-y-0 !left-auto !start-0 rtl:data-[state=open]:slide-in-from-right ltr:data-[state=open]:slide-in-from-left lg:hidden"
      >
        <DialogTitle className="sr-only">القائمة</DialogTitle>
        <SidebarBrand />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Suspense><SidebarNav onNavigate={() => onOpenChange(false)} /></Suspense>
        </div>
      </DialogContent>
    </Dialog>
  );
}
