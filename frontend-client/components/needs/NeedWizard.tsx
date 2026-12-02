"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Briefcase, Cog, Hammer, Wrench } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { trackUsage } from "@/lib/analytics/usage";
import {
  NEED_ROUTES,
  nextNeedStep,
  type NeedKind,
  type NeedScope,
} from "@/lib/needs/route-need";

interface Choice {
  value: string;
  title: string;
  hint: string;
  icon: typeof Cog;
}

/**
 * «محتاج إيه؟»: two short questions, then a redirect to the existing create flow
 * (open-market quote request, «اطلب فني», or a tender). Every answer and the
 * final destination are tracked (docs/ANALYTICS.md, needs.*).
 */
export function NeedWizard() {
  const { t, dir } = useI18n();
  const router = useRouter();
  const [kind, setKind] = useState<NeedKind | null>(null);
  const [scope, setScope] = useState<NeedScope | null>(null);
  const n = t.needs;
  const Chevron = dir === "rtl" ? ArrowLeft : ArrowRight;
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;

  useEffect(() => {
    trackUsage("needs.opened");
  }, []);

  const step = nextNeedStep(kind, scope);
  const destination = step.type === "route" ? step.destination : null;

  useEffect(() => {
    if (!destination) return;
    trackUsage("needs.routed", { destination });
    router.push(NEED_ROUTES[destination]);
  }, [destination, router]);

  const answerKind = (value: NeedKind) => {
    trackUsage("needs.answered", { step: "KIND", answer: value });
    setKind(value);
  };
  const answerScope = (value: NeedScope) => {
    trackUsage("needs.answered", { step: "SCOPE", answer: value });
    setScope(value);
  };

  const asking = step.type === "ask" ? step.step : null;
  const choices: Choice[] =
    asking === "SCOPE"
      ? [
          { value: "SINGLE", title: n.scopeSingle, hint: n.scopeSingleHint, icon: Wrench },
          { value: "PROJECT", title: n.scopeProject, hint: n.scopeProjectHint, icon: Briefcase },
        ]
      : [
          { value: "PARTS", title: n.kindParts, hint: n.kindPartsHint, icon: Cog },
          { value: "WORK", title: n.kindWork, hint: n.kindWorkHint, icon: Hammer },
        ];

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{n.title}</h1>
        <p className="text-muted-foreground">{n.subtitle}</p>
      </header>

      {!asking ? (
        <p role="status" className="text-muted-foreground">
          {n.routing}
        </p>
      ) : (
        <section aria-labelledby="need-question" className="space-y-4">
          <p className="text-xs font-semibold text-muted-foreground">
            {n.stepOf.replace("{n}", asking === "KIND" ? "1" : "2").replace("{total}", "2")}
          </p>
          <h2 id="need-question" className="text-xl font-semibold">
            {asking === "KIND" ? n.kindQuestion : n.scopeQuestion}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {choices.map((c) => (
              <li key={c.value}>
                <button
                  type="button"
                  data-testid={`need-choice-${c.value.toLowerCase()}`}
                  onClick={() => (asking === "KIND" ? answerKind(c.value as NeedKind) : answerScope(c.value as NeedScope))}
                  className="block h-full w-full rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <Card className="flex min-h-[44px] items-start gap-3 p-4 transition-colors hover:border-primary/40 hover:bg-surface">
                    <c.icon className="mt-0.5 size-5 shrink-0 text-electric" aria-hidden />
                    <span className="flex-1 space-y-1">
                      <span className="block font-semibold">{c.title}</span>
                      <span className="block text-sm text-muted-foreground">{c.hint}</span>
                    </span>
                    <Chevron className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Card>
                </button>
              </li>
            ))}
          </ul>
          {asking === "SCOPE" ? (
            <button
              type="button"
              onClick={() => {
                setScope(null);
                setKind(null);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-primary hover:underline"
            >
              <BackIcon className="size-4" aria-hidden />
              {n.back}
            </button>
          ) : null}
        </section>
      )}
    </div>
  );
}
