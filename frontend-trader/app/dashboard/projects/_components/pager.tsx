"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { interpolate, useI18n } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";

export function Pager({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  const { t, locale } = useI18n();
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={t.projects.pagination} className="flex items-center justify-between gap-3">
      <Button variant="outline" size="sm" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        <ChevronRight className="ltr:rotate-180" aria-hidden="true" />
        {t.common.previous}
      </Button>
      <span className="numeric text-sm text-muted-foreground">
        {interpolate(t.projects.pageOf, {
          page: formatNumber(page, locale),
          total: formatNumber(totalPages, locale),
        })}
      </span>
      <Button variant="outline" size="sm" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>
        {t.common.next}
        <ChevronLeft className="ltr:rotate-180" aria-hidden="true" />
      </Button>
    </nav>
  );
}
