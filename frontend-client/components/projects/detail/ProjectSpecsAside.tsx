"use client";

import type * as React from "react";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import type { ProjectSpecification } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { projectCopy } from "@/lib/projects/project-meta";

export type SpecRow = { label: string; value: React.ReactNode };

/** Read-only technical specs per elevator + the support card (project page aside). */
export function ProjectSpecsAside({
  specs,
  specRows,
}: {
  specs: ProjectSpecification[];
  /** Localised label/value rows for one spec — built by the page. */
  specRows: (spec: ProjectSpecification) => SpecRow[];
}) {
  const { t, locale } = useLanguage();
  const copy = projectCopy(locale === "ar" ? "ar" : "en");

  return (
    <aside className="space-y-6 lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:self-start">
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-border bg-surface/60 px-4 py-3.5 md:px-5">
          <Settings2 className="size-4 text-primary" />
          <h2 className="text-small font-semibold text-foreground">{copy.specs}</h2>
        </div>
        {specs.length === 0 ? (
          <p className="p-5 text-small text-muted-foreground">—</p>
        ) : (
          specs.map((spec, i) => (
            <div key={spec.id} className="border-b border-border p-4 last:border-b-0 md:p-5">
              {specs.length > 1 && (
                <p className="mb-3 text-caption font-semibold uppercase tracking-wide text-primary">
                  {copy.elevator} {(spec.elevatorIndex ?? i) + 1}
                </p>
              )}
              <dl className="space-y-2.5 text-small">
                {specRows(spec).map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{row.label}</dt>
                    <dd className="text-end font-semibold">{row.value}</dd>
                  </div>
                ))}
              </dl>
              {Array.isArray(spec.features) && spec.features.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-caption text-muted-foreground">{copy.features}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {spec.features.map((f) => (
                      <Badge key={f} variant="secondary">
                        {f}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {spec.notes && (
                <p className="mt-4 rounded-md bg-surface p-3 text-caption leading-relaxed text-muted-foreground">
                  <span className="font-semibold text-foreground">{copy.notes}: </span>
                  {spec.notes}
                </p>
              )}
            </div>
          ))
        )}
      </Card>

      <Card className="p-5">
        <p className="text-body font-semibold text-foreground">{copy.supportTitle}</p>
        <p className="mt-1.5 text-small leading-relaxed text-muted-foreground">{copy.supportBody}</p>
        <Button variant="outline" size="lg" asChild className="mt-4 w-full">
          <Link href="/support">{t.nav.support}</Link>
        </Button>
      </Card>
    </aside>
  );
}
