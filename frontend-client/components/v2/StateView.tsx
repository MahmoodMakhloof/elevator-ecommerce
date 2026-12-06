"use client";

/**
 * The non-happy states of a v2 screen (docs/UX_STATES_AUDIT.md, ق١٢):
 * empty, error (with retry), offline, and sign-in needed. One calm block on
 * the background, a Lucide icon on a soft disc, one sentence, one action.
 */
import * as React from "react";
import Link from "next/link";
import { AlertCircle, LogIn, WifiOff } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { useV2 } from "@/lib/i18n/v2";

export function StateView({
  icon,
  title,
  body,
  action,
  tone = "neutral",
  className,
  visual,
}: {
  icon: React.ReactNode;
  /** Replaces the icon disc with a larger illustration (e.g. the waiting request's motion). */
  visual?: React.ReactNode;
  title: React.ReactNode;
  body?: React.ReactNode;
  action?: React.ReactNode;
  tone?: "neutral" | "danger" | "signal";
  className?: string;
}) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("v2-rise flex flex-col items-center gap-4 px-4 py-12 text-center", className)}>
      {visual ?? <span
        aria-hidden
        className={cn(
          "grid size-16 place-items-center rounded-full [&_svg]:size-7",
          tone === "danger" ? "bg-destructive-soft text-destructive" : tone === "signal" ? "bg-signal-soft text-signal-soft-foreground" : "bg-action-soft text-action-text",
        )}
      >
        {icon}
      </span>}
      <div className="flex max-w-sm flex-col gap-2">
        <p className="text-base font-semibold">{title}</p>
        {body ? <p className="text-sm leading-relaxed text-muted-foreground">{body}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }: { message?: string | null; onRetry?: () => void; className?: string }) {
  const c = useV2();
  return (
    <StateView
      tone="danger"
      className={className}
      icon={<AlertCircle strokeWidth={1.75} />}
      title={c.states.errorTitle}
      body={message}
      action={
        onRetry ? (
          <button type="button" onClick={onRetry} className="focus-ring press h-12 rounded-md border-[1.5px] border-border-strong bg-card px-5 text-[15px] font-semibold">
            {c.states.retry}
          </button>
        ) : null
      }
    />
  );
}

export function SignInState({ redirect, className }: { redirect: string; className?: string }) {
  const c = useV2();
  return (
    <StateView
      className={className}
      icon={<LogIn strokeWidth={1.75} />}
      title={c.states.signInTitle}
      body={c.states.signInBody}
      action={
        <Link href={`/login?redirect=${encodeURIComponent(redirect)}`} className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
          {c.states.signIn}
        </Link>
      }
    />
  );
}

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** navigator.onLine as a store; true on the server. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

/** Calls `onBack` once the connection returns (to refetch). */
export function useOnReconnect(onBack: () => void) {
  useEffect(() => {
    window.addEventListener("online", onBack);
    return () => window.removeEventListener("online", onBack);
  }, [onBack]);
}

/** A slim notice above the content while offline; cached data stays visible. */
export function OfflineBanner({ className }: { className?: string }) {
  const online = useOnline();
  const c = useV2();
  if (online) return null;
  return (
    <div role="status" className={cn("v2-fade flex items-start gap-3 rounded-md bg-signal-soft px-4 py-3 text-[13px] leading-relaxed text-signal-soft-foreground", className)}>
      <WifiOff aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
      <span>
        <b className="font-semibold">{c.states.offlineTitle}.</b> {c.states.offlineBody}
      </span>
    </div>
  );
}
