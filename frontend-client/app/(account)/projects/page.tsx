"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import {
  FileText,
  Plus,
  Search,
  LifeBuoy,
  ArrowRight,
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import type { Project } from "@/lib/types";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { GuidancePanel } from "@/components/ui/guidance-panel";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/layout/PageContainer";
import { cn } from "@/lib/utils";
import { projectCopy, projectRef, projectStatusKey } from "@/lib/projects/project-meta";

type Filter = "ALL" | "DRAFT" | "ACTIVE" | "ORDERED" | "CANCELLED";

const matchesFilter = (p: Project, f: Filter) => {
  switch (f) {
    case "ALL":
      return true;
    case "ACTIVE":
      return p.status === "PENDING_QUOTES" || p.status === "QUOTED";
    default:
      return p.status === f;
  }
};

export default function ProjectsPage() {
  const { t, locale } = useI18n();
  const copy = projectCopy(locale);
  const { ready } = useRequireAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getProjects();
      setProjects(data || []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ready) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter(
      (p) =>
        matchesFilter(p, filter) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          projectRef(p.id).toLowerCase().includes(q) ||
          (p.description ?? "").toLowerCase().includes(q)),
    );
  }, [projects, filter, query]);

  if (!ready) return null;

  const count = (f: Filter) => projects.filter((p) => matchesFilter(p, f)).length;

  const filters: { key: Filter; label: string }[] = [
    { key: "ALL", label: copy.all },
    { key: "DRAFT", label: t.projects.status[projectStatusKey.DRAFT] },
    { key: "ACTIVE", label: t.projects.status.inProgress },
    { key: "ORDERED", label: t.projects.status.ordered },
    { key: "CANCELLED", label: t.projects.status.cancelled },
  ];

  const hasProjects = !loading && !error && projects.length > 0;
  // The empty state carries its own "create first project" CTA, so the header
  // one steps aside there — one electric action per screen.
  const showHeaderCta = !(!loading && !error && projects.length === 0);
  const newQuoteLabel = locale === "ar" ? "طلب عرض سعر جديد" : "Request a new quote";

  return (
    <PageContainer>
      <PageHeader
        title={t.projects.myProjects}
        description={copy.subtitle}
        actions={
          showHeaderCta ? (
            <Button variant="electric" size="lg" asChild className="w-full sm:w-auto">
              <Link href="/projects/new">
                <Plus className="size-4" />
                {newQuoteLabel}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <div className="space-y-6">

        <GuidancePanel
          storageKey="projects"
          title={t.guidance.projects.title}
          steps={[
            t.guidance.projects.step1,
            t.guidance.projects.step2,
            t.guidance.projects.step3,
            t.guidance.projects.step4,
            t.guidance.projects.step5,
          ]}
          learnMoreHref="/how-it-works#projects"
        />

        {/* Toolbar */}
        {hasProjects && (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0 lg:pb-0">
              {filters.map(({ key, label }) => {
                const active = filter === key;
                return (
                  <Button
                    key={key}
                    type="button"
                    variant={active ? "default" : "outline"}
                    size="lg"
                    onClick={() => setFilter(key)}
                    aria-pressed={active}
                    className={cn(
                      "shrink-0 snap-start rounded-full px-4 font-medium",
                      !active && "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-caption tabular-nums",
                        active ? "bg-primary-foreground/20" : "bg-muted",
                      )}
                    >
                      {count(key)}
                    </span>
                  </Button>
                );
              })}
            </div>
            <div className="flex w-full gap-3 lg:w-auto">
              <div className="relative flex-1 lg:w-72">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={copy.searchPlaceholder}
                  className="ps-9"
                  aria-label={copy.searchPlaceholder}
                />
              </div>
            </div>
          </div>
        )}

        {/* Grid */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx} className="overflow-hidden">
                <div className="flex justify-between border-b border-border px-4 py-3 md:px-5">
                  <Skeleton className="h-4 w-24 rounded" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <div className="space-y-5 p-4 md:p-5">
                  <Skeleton className="h-5 w-3/4 rounded" />
                  <Skeleton className="h-4 w-full rounded" />
                  <Skeleton className="h-20 w-full rounded-md" />
                  <Skeleton className="h-2 w-full rounded-full" />
                  <Skeleton className="h-4 w-1/2 rounded" />
                </div>
              </Card>
            ))}
          </div>
        ) : error ? (
          <ErrorState description={t.projectDetails.errors.loadFailed} onRetry={load} />
        ) : projects.length === 0 ? (
          <EmptyState
            className="py-20"
            icon={<FileText />}
            title={t.projects.noProjects}
            description={t.projects.noProjectsDescription}
            action={
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button variant="electric" size="lg" asChild>
                  <Link href="/projects/new">
                    <Plus className="size-5" />
                    {t.projects.createFirstProject}
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/how-it-works">{t.nav.howItWorks}</Link>
                </Button>
              </div>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            className="py-16"
            icon={<Search />}
            title={copy.noMatches}
            description={copy.noMatchesHint}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-3">
            {visible.map((project, i) => (
              <motion.div
                key={project.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(i * 0.04, 0.3) }}
              >
                <ProjectCard project={project} />
              </motion.div>
            ))}
          </div>
        )}

        {/* Support */}
        {!loading && !error && (
          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-border pt-6 text-small text-muted-foreground">
            <LifeBuoy className="size-4" />
            {copy.supportTitle}
            <Link
              href="/support"
              className="inline-flex min-h-11 items-center gap-1 font-medium text-foreground hover:text-primary"
            >
              {t.nav.support}
              <ArrowRight className="size-3.5 rtl:rotate-180" />
            </Link>
          </p>
        )}
      </div>
    </PageContainer>
  );
}
