"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { statusTone } from "@/lib/status";

export interface StatusBadgeProps { status: string | null | undefined; label?: React.ReactNode; className?: string }

/** A status pill whose colour always comes from lib/status — never pick a variant by hand. */
export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  return <Badge variant={statusTone(status)} className={className}>{label ?? status}</Badge>;
}
