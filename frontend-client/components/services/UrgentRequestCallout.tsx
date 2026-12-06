"use client";

import Link from "next/link";
import { Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { offerRequestHref } from "@/lib/services/offer-request";
import { cn } from "@/lib/utils";

/**
 * Urgent breakdown: the same offers request, flagged urgent, for nearby
 * technicians (open market, owner decision 2026-12-06). People first: a
 * trapped passenger is a call to the emergency services, not a form.
 */
export function UrgentRequestCallout({ className }: { className?: string }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  return (
    <div className={cn("flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-destructive-soft text-destructive">
          <Siren className="size-5" strokeWidth={1.75} aria-hidden />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold text-foreground">{L("عطل عاجل؟", "An urgent breakdown?")}</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-text-muted">
            {L(
              "أرسل طلبًا مُعلَّمًا بأنه عاجل إلى الفنيين القريبين. وإن كان أحد عالقًا في المصعد فاتصل بالطوارئ فورًا.",
              "Send a request marked urgent to nearby technicians. If someone is trapped in the elevator, call the emergency services now.",
            )}
          </p>
        </div>
      </div>
      <Button asChild variant="outline" size="lg" className="w-full shrink-0 sm:w-auto">
        <Link href={offerRequestHref("repair", { urgent: true })}>{L("أرسل طلبًا عاجلًا", "Send an urgent request")}</Link>
      </Button>
    </div>
  );
}
