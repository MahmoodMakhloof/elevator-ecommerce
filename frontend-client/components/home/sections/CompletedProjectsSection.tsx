"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectCard } from "@/components/projects-gallery/ProjectCard";
import { useI18n } from "@/lib/i18n";
import type { CompletedProject } from "@/lib/trust/types";

/**
 * "Latest works": real completed projects from the admin, already filtered by
 * `showcaseProjects()` (at least three with a cover photo). Renders nothing
 * otherwise, so the home page never shows an empty or made-up track record.
 *
 * Carries the old site's look: a deep navy band with tall full-bleed photo
 * cards (title + location + "N elevators – N floors" on a gradient). Phones
 * get a swipeable row; desktops a four-column grid.
 */
export function CompletedProjectsSection({ projects }: { projects: CompletedProject[] }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  if (projects.length === 0) return null;

  return (
    <section aria-labelledby="latest-works-title" className="relative overflow-hidden bg-scrim py-14 text-scrim-foreground md:py-20">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-80 max-w-4xl rounded-full bg-electric/15 blur-3xl" />
      <div className="container relative mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-8 max-w-2xl text-center md:mb-12">
          <p className="text-sm font-semibold text-electric md:text-base">
            {L("أهم أعمالنا في توريد وتركيب وصيانة المصاعد", "Our key elevator supply, installation and maintenance work")}
          </p>
          <h2 id="latest-works-title" className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
            {L("أحدث أعمالنا", "Our latest work")}
          </h2>
          <p className="mt-3 text-scrim-foreground/70">
            {L("مصاعد شغّالة فعلاً في مشاريع حقيقية في مصر.", "Elevators running today in real projects across Egypt.")}
          </p>
        </div>

        <ul className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 scrollbar-hide sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible">
          {projects.map((project) => (
            <li key={project.id} className="w-[72vw] shrink-0 snap-start sm:w-[44%] lg:w-auto">
              <ProjectCard project={project} variant="poster" headingLevel="h3" />
            </li>
          ))}
        </ul>

        <div className="pt-8 text-center md:pt-12">
          <Button size="lg" variant="electric" asChild>
            <Link href="/projects-gallery">
              {L("شوف كل أعمالنا", "See all our work")}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
