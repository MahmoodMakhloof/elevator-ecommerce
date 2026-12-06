import { AlertCircle, CheckCircle2 } from "lucide-react";

import { cn } from "@/lib/utils";

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  /** Omit when the body draws its own heading (the sign-in steps). */
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-card p-6 shadow-2 sm:p-8">
      {title ? (
        <div className="mb-6 flex flex-col gap-2">
          <AuthHeading title={title} body={subtitle} />
        </div>
      ) : null}
      <div>{children}</div>
      {footer ? <div className="mt-6 border-t border-divider pt-4 text-center text-sm text-text-muted">{footer}</div> : null}
    </div>
  );
}

/** A-Phone's heading: 24/700 title and one 14px muted line (ق٥). */
export function AuthHeading({ title, body }: { title: React.ReactNode; body?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold leading-[1.35]">{title}</h1>
      {body ? <p className="text-sm leading-relaxed text-text-muted">{body}</p> : null}
    </div>
  );
}

/** The step bar of the sign-in references: 4px segments, done = action blue. */
export function AuthSteps({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <div className="mb-6 flex gap-2" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn("h-1 flex-1 rounded-full", i < step ? "bg-action" : "bg-border")} />
      ))}
    </div>
  );
}

export function AuthAlert({ tone = "error", title, children }: { tone?: "error" | "success"; title?: React.ReactNode; children: React.ReactNode }) {
  const Icon = tone === "error" ? AlertCircle : CheckCircle2;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-md px-4 py-3 text-sm",
        tone === "error" ? "bg-destructive-soft text-destructive" : "bg-success-soft text-success"
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="flex flex-col gap-1">
        {title ? <span className="font-medium">{title}</span> : null}
        <span className={cn(title && "text-foreground/80")}>{children}</span>
      </div>
    </div>
  );
}

export function FieldError({ id, children }: { id?: string; children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="text-[13px] font-medium text-destructive">
      {children}
    </p>
  );
}
