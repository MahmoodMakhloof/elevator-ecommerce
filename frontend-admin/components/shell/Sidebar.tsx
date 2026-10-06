"use client";
import { Suspense } from "react";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { SidebarNav } from "./SidebarNav";

export function SidebarBrand() {
  return (
    <div className="flex h-16 shrink-0 items-center border-b border-border px-5">
      <MontraLogo size="sm" descriptor="لوحة الإدارة" />
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-border bg-card lg:flex">
      <SidebarBrand />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <Suspense><SidebarNav /></Suspense>
      </div>
    </aside>
  );
}
