"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import {
  FileText,
  Plus,
  Clock,
  CheckCircle2,
  ArrowUpDown,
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
  const totalElevators = projects.reduce((sum, p) => sum + (p.elevatorsCount || 0), 0);

  const stats = [
    { icon: FileText, value: projects.length, label: t.projects.title },
    { icon: Clock, value: count("ACTIVE"), label: t.projects.status.inProgress },
    { icon: CheckCircle2, value: count("ORDERED"), label: t.projects.status.ordered },
    { icon: ArrowUpDown, value: totalElevators, label: copy.totalElevators },
  ];

  const filters: { key: Filter; label: string }[] = [
    { key: "ALL", label: copy.all },
    { key: "DRAFT", label: t.projects.status[projectStatusKey.DRAFT] },
    { key: "ACTIVE", label: t.projects.status.inProgress },
    { key: "ORDERED", label: t.projects.status.ordered },
    { key: "CANCELLED", label: t.projects.status.cancelled },
  ];

  const hasProjects = !loading && !error && projects.length > 0;

  return (
    <div className="min-h-screen bg-background">
      {/* Hero band */}
      <section className="relative overflow-hidden border-b border-border bg-ink text-ink-foreground">
        <div className="blueprint-grid pointer-events-none absolute inset-0 opacity-50" />
        <div className="container relative mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-ink-foreground/15 bg-ink-foreground/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-electric">
                <FileText className="size-3.5" />
                {t.projects.title}
              </span>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {t.projects.myProjects}
              </h1>
              <p className="leading-relaxed text-ink-foreground/70">{copy.subtitle}</p>
            </div>
            <Button variant="electric" size="lg" asChild className="shrink-0">
              <Link href="/projects/new">
                <Plus className="size-5" />
                {t.projects.createNew}
              </Link>
            </Button>
          </div>

          {hasProjects && (
            <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {stats.map(({ icon: Icon, value, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 rounded-md border border-ink-foreground/10 bg-ink-foreground/5 px-4 py-3"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-electric/15 text-electric">
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <dd className="text-2xl font-bold leading-none tabular-nums">{value}</dd>
                    <dt className="mt-1 truncate text-xs text-ink-foreground/65">{label}</dt>
                  </div>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      <div className="container mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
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
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0 lg:pb-0">
              {filters.map(({ key, label }) => {
                const active = filter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-electric/40 hover:text-foreground",
                    )}
                  >
                    {label}
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-xs tabular-nums",
                        active ? "bg-primary-foreground/20" : "bg-muted",
                      )}
                    >
                      {count(key)}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="relative w-full lg:w-80">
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
        )}

        {/* Grid */}
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx} className="overflow-hidden">
                <div className="flex justify-between border-b border-border px-5 py-3">
                  <Skeleton className="h-4 w-24 rounded" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <div className="space-y-5 p-5">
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
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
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

        {/* Support strip */}
        {!loading && !error && (
          <div className="flex flex-col items-start gap-4 rounded-lg border border-border bg-surface/60 p-5 sm:flex-row sm:items-center">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-electric/10 text-electric">
              <LifeBuoy className="size-5" />
            </span>
            <div className="flex-1">
              <p className="font-semibold">{copy.supportTitle}</p>
              <p className="text-sm text-muted-foreground">{copy.supportBody}</p>
            </div>
            <Button variant="outline" asChild>
              <Link href="/support">
                {t.nav.support}
                <ArrowRight className="size-4 rtl:rotate-180" />
              </Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
