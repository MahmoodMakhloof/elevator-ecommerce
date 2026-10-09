"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { ProjectCard } from "@/components/projects-gallery/ProjectCard";
import { useI18n } from "@/lib/i18n";
import type { CompletedProject } from "@/lib/trust/types";

/**
 * "Our work": real completed projects from the admin, already filtered by
 * `showcaseProjects()` (at least three with a cover photo). Renders nothing
 * otherwise, so the home page never shows an empty or made-up track record.
 * Phones get a swipeable row; desktops a three-column grid.
 */
export function CompletedProjectsSection({ projects }: { projects: CompletedProject[] }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  if (projects.length === 0) return null;

  return (
    <section aria-labelledby="our-work-title" className="py-12 md:py-20">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          align="center"
          eyebrow={L("شغلنا", "Our work")}
          eyebrowVariant="electric"
          title={L("مشاريع نفّذناها", "Projects we delivered")}
          description={L("أسانسيرات شغّالة فعلاً في مصر، مش صور كتالوج.", "Elevators running in Egypt today, not catalogue shots.")}
          className="mx-auto mb-8 max-w-2xl md:mb-10"
        />
        <h2 id="our-work-title" className="sr-only">
          {L("مشاريع نفّذناها", "Projects we delivered")}
        </h2>

        <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 scrollbar-hide sm:mx-0 sm:px-0 lg:grid lg:grid-cols-3 lg:overflow-visible">
          {projects.map((project) => (
            <div key={project.id} className="w-[78vw] shrink-0 snap-start sm:w-[46%] lg:w-auto">
              <ProjectCard project={project} />
            </div>
          ))}
        </div>

        <div className="pt-8 text-center md:pt-10">
          <Button size="lg" variant="outline" asChild>
            <Link href="/projects-gallery">
              {L("شوف كل شغلنا", "See all our work")}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
