"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { statusTone, type StatusDomain } from "@/lib/status";

export interface StatusBadgeProps {
  status: string | null | undefined;
  label?: React.ReactNode;
  className?: string;
  /** Domain whose tone overrides apply (see lib/status). Omit for the global mapping. */
  domain?: StatusDomain;
}

/** A status pill whose colour always comes from lib/status (optionally per domain) — never pick a variant by hand. */
export function StatusBadge({ status, label, className, domain }: StatusBadgeProps) {
  return <Badge variant={statusTone(status, domain)} className={className}>{label ?? status}</Badge>;
}
