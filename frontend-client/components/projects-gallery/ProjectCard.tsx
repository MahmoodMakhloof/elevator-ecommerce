import Link from "next/link";
import { ArrowUpDown, Building2, CalendarCheck, Images, Layers, MapPin } from "lucide-react";
import { projectTitle, type CompletedProject } from "@/lib/trust/types";
import { ProjectImage } from "./ProjectImage";

/**
 * Gallery tile — server component, Arabic (the indexable version). Photo-first:
 * the whole tile is the link. Renders only the public, whitelisted project
 * fields (no supplier or factory identity ever reaches this shape).
 */
export function ProjectCard({ project, priority = false }: { project: CompletedProject; priority?: boolean }) {
  const title = projectTitle(project);
  const cover = project.images[0];
  return (
    <Link
      href={`/projects-gallery/${encodeURIComponent(project.id)}`}
      className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        <ProjectImage
          src={cover}
          alt={title}
          priority={priority}
          sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
          className="transition-transform duration-500 group-hover:scale-[1.03]"
        />
        {project.images.length > 1 && (
          <span className="absolute bottom-3 start-3 inline-flex items-center gap-1 rounded-full bg-navy/75 px-2.5 py-1 text-caption font-medium text-navy-foreground backdrop-blur">
            <Images className="h-3.5 w-3.5" aria-hidden />
            {project.images.length} صور
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h2 className="line-clamp-2 text-h3 text-foreground transition-colors group-hover:text-primary">{title}</h2>
        <ProjectFacts project={project} />
      </div>
    </Link>
  );
}

/** Compact facts row (governorate · building type · floors/elevators). */
export function ProjectFacts({ project }: { project: CompletedProject }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-small text-muted-foreground">
      <li className="inline-flex items-center gap-1.5">
        <MapPin className="h-4 w-4 text-primary" aria-hidden />
        {project.governorate}
      </li>
      <li className="inline-flex items-center gap-1.5">
        <Building2 className="h-4 w-4 text-primary" aria-hidden />
        {project.buildingType}
      </li>
      <li className="inline-flex items-center gap-1.5">
        <Layers className="h-4 w-4 text-primary" aria-hidden />
        {project.floors} دور
        {project.elevatorsCount ? ` · ${project.elevatorsCount} ${project.elevatorsCount === 1 ? "مصعد" : "مصاعد"}` : ""}
      </li>
    </ul>
  );
}

function completedLabel(value: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("ar-EG-u-nu-latn", { year: "numeric", month: "long", timeZone: "Africa/Cairo" });
}

/** Detail-page facts as a definition list — label at the start, value at the end. */
export function ProjectFactsList({ project }: { project: CompletedProject }) {
  const completed = completedLabel(project.completedAt);
  const rows: { icon: typeof MapPin; label: string; value: string }[] = [
    { icon: MapPin, label: "المحافظة", value: project.governorate },
    { icon: Building2, label: "نوع المبنى", value: project.buildingType },
    { icon: Layers, label: "عدد الأدوار", value: `${project.floors} دور` },
    ...(project.elevatorsCount
      ? [
          {
            icon: ArrowUpDown,
            label: "عدد المصاعد",
            value: `${project.elevatorsCount} ${project.elevatorsCount === 1 ? "مصعد" : "مصاعد"}`,
          },
        ]
      : []),
    ...(completed ? [{ icon: CalendarCheck, label: "تاريخ التسليم", value: completed }] : []),
  ];
  return (
    <dl className="divide-y divide-border">
      {rows.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
          <dt className="inline-flex items-center gap-2 text-small text-muted-foreground">
            <Icon className="h-4 w-4 text-primary" aria-hidden />
            {label}
          </dt>
          <dd className="text-end text-small font-semibold text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
