import type { LucideIcon } from "lucide-react";

/**
 * The one heading used by every card on the service-request detail page
 * (timeline aside): visit, report, quote and receipt cards share the same
 * icon chip + h2 + optional description so the page reads as one system.
 */
export function RequestCardHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 space-y-1 pt-1.5">
        <h2 className="text-h3 text-foreground">{title}</h2>
        {description ? (
          <p className="text-small leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
    </div>
  );
}
