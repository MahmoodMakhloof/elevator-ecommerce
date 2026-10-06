"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { Project } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ListPageSkeleton } from "@/components/ui/list-page-skeleton";
import { PageContainer } from "@/components/layout/PageContainer";
import { formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { ChevronLeft, FileText, Package } from "lucide-react";

/** Locale-aware elevator count (Arabic needs four plural forms). */
const elevatorCountLabel = (count: number, locale: string): string => {
  if (locale !== "ar") {
    return `${count} ${count === 1 ? "elevator" : "elevators"}`;
  }
  if (count === 1) return "مصعد واحد";
  if (count === 2) return "مصعدان";
  if (count >= 3 && count <= 10) return `${count} مصاعد`;
  return `${count} مصعدًا`;
};

export default function ProjectOrdersPage() {
  const { t, locale } = useI18n();
  const { ready } = useRequireAuth();
  const [orderedProjects, setOrderedProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadProjects = async () => {
    setLoading(true);
    setError(false);
    try {
      // No customer-facing "list project orders" endpoint exists; every
      // ORDERED project has exactly one order at /project-orders/{projectId},
      // so the ordered projects ARE the customer's project orders.
      const data: Project[] = (await apiClient.getProjects()) || [];
      setOrderedProjects(data.filter((p) => p.status === "ORDERED"));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ready) {
      loadProjects();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!ready) {
    return (
      <PageContainer>
        <ListPageSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t.projectOrders.title}
        description={t.projectOrders.description}
        actions={
          <Button variant="outline" size="lg" asChild className="w-full sm:w-auto">
            <Link href="/projects">
              <FileText className="size-4" />
              {t.projectOrders.goToProjects}
            </Link>
          </Button>
        }
      />

      {loading ? (
        <ListPageSkeleton />
      ) : error ? (
        <ErrorState
          title={t.projectOrders.loadFailed}
          description={t.projectOrders.errorDescription}
          onRetry={loadProjects}
        />
      ) : orderedProjects.length === 0 ? (
        <EmptyState
          icon={<Package />}
          title={t.projectOrders.empty}
          description={t.projectOrders.emptyDescription}
          action={
            <Button variant="electric" asChild>
              <Link href="/projects">{t.projectOrders.goToProjects}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4">
          {orderedProjects.map((project, idx) => (
            <motion.div
              key={project.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(idx * 0.04, 0.2) }}
            >
              <Link
                href={`/project-orders/${project.id}`}
                className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="hover-lift overflow-hidden">
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:p-5">
                    {/* Identity + meta */}
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                        <Package className="size-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="line-clamp-2 text-body font-semibold text-foreground">
                            {project.name}
                          </p>
                          <StatusBadge
                            status={project.status}
                            label={t.projects.status.ordered}
                          />
                        </div>
                        <p className="text-small text-muted-foreground">
                          {formatDate(project.updatedAt, locale)}
                          <span className="mx-1.5 text-border-strong">·</span>
                          {elevatorCountLabel(project.elevatorsCount, locale)}
                        </p>
                      </div>
                    </div>

                    {/* Action */}
                    <div className="flex items-center justify-between gap-5 border-t border-border pt-3 sm:justify-end sm:border-0 sm:pt-0">
                      <span className="text-small font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                        {t.projectOrders.viewOrder}
                      </span>
                      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-foreground">
                        <ChevronLeft className="size-4 ltr:rotate-180" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
