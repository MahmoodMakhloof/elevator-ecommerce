"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import type { Project } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { ChevronLeft, FileText, Package } from "lucide-react";

export default function ProjectOrdersPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { user, token, fetchUser } = useAuthStore();
  const [orderedProjects, setOrderedProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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
    // Wait for hydration from localStorage
    if (!mounted) return;

    // If no token, user is definitely not logged in
    if (!token) {
      router.push("/login?redirect=/project-orders");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        router.push("/login?redirect=/project-orders");
      });
      return;
    }

    // User is logged in, load projects with orders
    if (user) {
      loadProjects();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, user, token, router, fetchUser]);

  if (!mounted) {
    return (
      <PageContainer>
        <ProjectOrdersSkeleton />
      </PageContainer>
    );
  }

  if (!token) {
    return null; // Will redirect to login
  }

  if (!user) {
    return (
      <PageContainer>
        <ProjectOrdersSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline" className="uppercase tracking-wide">
            {locale === "ar" ? "حسابي" : "My account"}
          </Badge>
        }
        title={t.projectOrders.title}
        description={t.projectOrders.description}
        actions={
          <Button variant="outline" asChild>
            <Link href="/projects">
              <FileText className="size-4" />
              {t.projectOrders.goToProjects}
            </Link>
          </Button>
        }
      />

      {loading ? (
        <ProjectOrdersSkeleton />
      ) : error ? (
        <ErrorState
          title={t.projectOrders.loadFailed}
          description={
            locale === "ar"
              ? "حدث خطأ غير متوقع. حاول مرة أخرى."
              : "Something went wrong. Please try again."
          }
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
              <Link href={`/project-orders/${project.id}`} className="group block">
                <Card className="hover-lift overflow-hidden">
                  <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
                    {/* Identity + meta */}
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                        <Package className="size-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-semibold tracking-tight">
                            {project.name}
                          </p>
                          <Badge variant="success">
                            {t.projects.status.ordered}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {formatDate(project.updatedAt)}
                          <span className="mx-1.5 text-border-strong">·</span>
                          {project.elevatorsCount}{" "}
                          {locale === "ar" ? "مصعد" : project.elevatorsCount === 1 ? "elevator" : "elevators"}
                        </p>
                      </div>
                    </div>

                    {/* Action */}
                    <div className="flex items-center justify-between gap-5 sm:justify-end">
                      <span className="text-sm font-medium text-muted-foreground transition-colors group-hover:text-foreground">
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

function ProjectOrdersSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-3 border-b border-border pb-6">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Skeleton key={idx} className="h-24 rounded-md" />
        ))}
      </div>
    </div>
  );
}
