import Link from "next/link";
import { Building2, Layers, MapPin } from "lucide-react";
import { projectTitle, type CompletedProject } from "@/lib/trust/types";

/**
 * Gallery tile — server component, Arabic (the indexable version).
 * `poster` is the old-site "latest works" look: a tall full-bleed photo with
 * the title and facts on a dark gradient at the bottom.
 */
export function ProjectCard({
  project,
  variant = "card",
  headingLevel = "h2",
}: {
  project: CompletedProject;
  variant?: "card" | "poster";
  headingLevel?: "h2" | "h3";
}) {
  const title = projectTitle(project);
  const cover = project.images[0];
  const Heading = headingLevel;

  if (variant === "poster") {
    return (
      <Link
        href={`/projects-gallery/${encodeURIComponent(project.id)}`}
        className="group relative block aspect-[18/25] w-full overflow-hidden rounded-xl bg-scrim shadow-sm outline-none transition-shadow hover:shadow-lg focus-visible:ring-4 focus-visible:ring-ring"
      >
        {cover ? (
          <img
            src={cover}
            alt={title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
          />
        ) : null}
        <span
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-scrim via-scrim/45 to-transparent transition-opacity duration-500 group-hover:opacity-90"
        />
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1 scale-x-0 ltr:origin-left rtl:origin-right bg-electric transition-transform duration-500 group-hover:scale-x-100"
        />
        <div className="absolute inset-x-0 bottom-0 p-5 text-scrim-foreground sm:p-6">
          <Heading className="text-lg font-bold leading-snug sm:text-xl">{title}</Heading>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-scrim-foreground/80">
            <MapPin className="size-4 shrink-0 text-electric" aria-hidden />
            <span className="truncate">
              {project.governorate} · {project.buildingType}
            </span>
          </p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-scrim-foreground/20 bg-scrim/50 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
            <Layers className="size-3.5 text-electric" aria-hidden />
            {project.elevatorsCount ? `${project.elevatorsCount} ${project.elevatorsCount === 1 ? "مصعد" : "مصاعد"} – ` : ""}
            {project.floors} دور
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={`/projects-gallery/${encodeURIComponent(project.id)}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {cover ? (
          <img
            src={cover}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : null}
        {project.images.length > 1 && (
          <span className="absolute bottom-2 start-2 rounded-md bg-ink/70 px-2 py-0.5 text-xs text-ink-foreground">
            {project.images.length} صور
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h2 className="text-base font-bold leading-snug text-foreground">{title}</h2>
        <ProjectFacts project={project} />
      </div>
    </Link>
  );
}

export function ProjectFacts({ project }: { project: CompletedProject }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li className="inline-flex items-center gap-1">
        <MapPin className="size-3.5" aria-hidden />
        {project.governorate}
      </li>
      <li className="inline-flex items-center gap-1">
        <Building2 className="size-3.5" aria-hidden />
        {project.buildingType}
      </li>
      <li className="inline-flex items-center gap-1">
        <Layers className="size-3.5" aria-hidden />
        {project.floors} دور
        {project.elevatorsCount ? ` · ${project.elevatorsCount} ${project.elevatorsCount === 1 ? "مصعد" : "مصاعد"}` : ""}
      </li>
    </ul>
  );
}
