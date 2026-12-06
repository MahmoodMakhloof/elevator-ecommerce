"use client";

/** v7 motion on real data: an amount that glides to its new value, and the «تم الإرسال» moment. */
import { CheckCircle2 } from "lucide-react";
import { useTween } from "./use-tween";

export function TweenMoney({ value, format }: { value: number; format: (n: number) => string }) {
  const shown = useTween(value);
  // The accessible text is always the real (final) value.
  return (
    <>
      <span aria-hidden>{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

export function SentPill({ label }: { label: string }) {
  return (
    <span role="status" className="mx-sent inline-flex h-12 items-center gap-2 rounded-md bg-success px-5 text-[15px] font-semibold text-white">
      <style dangerouslySetInnerHTML={{ __html: "@keyframes mx-sent{0%{opacity:0;transform:scale(.9)}70%{opacity:1;transform:scale(1.03)}100%{opacity:1;transform:none}}.mx-sent{animation:mx-sent .36s cubic-bezier(.34,1.56,.64,1) both}@media (prefers-reduced-motion:reduce){.mx-sent{animation:none}}" }} />
      <CheckCircle2 className="size-5" aria-hidden />
      {label}
    </span>
  );
}
