"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronRight, DraftingCompass, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { ElevatorType } from "@/lib/cabin/types";
import { FALLBACK_PROFILES, useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { ReferenceGrid } from "./panels/ReferenceGrid";
import { useLocalizedName } from "./panels/shared";
import { ELEVATOR_TYPES, fill } from "./tools";

type Step = "type" | "reference";

/**
 * The first-visit start screen (Simple mode only): pick the kind of lift, then
 * a reference design or a clean cabin. Any way out — a reference, scratch,
 * Skip or Pro — marks the visitor onboarded, so it never comes back.
 *
 * It renders inside the hydration-gated workspace, so `onboarded` has already
 * been read back from storage: a returning visitor never sees it flash.
 */
export function StartScreen({ className }: { className?: string }) {
  const t = useStudioText();
  const [step, setStep] = useState<Step>("type");
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef<Step>(step);

  const setOnboarded = useStudioUiStore((s) => s.setOnboarded);
  const setMode = useStudioUiStore((s) => s.setMode);
  const setElevatorType = useCabinDesignStore((s) => s.setElevatorType);
  const applyModel = useCabinDesignStore((s) => s.applyModel);
  const startFromScratch = useCabinDesignStore((s) => s.startFromScratch);

  // Move focus to the new step's heading when the step changes (not on first paint).
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    heading.current?.focus();
  }, [step]);

  const done = () => {
    // Not setTool: on a phone that would open the panel over the cabin they came to see.
    useStudioUiStore.setState({ tool: "references" });
    setOnboarded(true);
  };
  const chooseType = (type: ElevatorType) => {
    setElevatorType(type);
    setStep("reference");
  };
  const goPro = () => {
    setMode("pro");
    setOnboarded(true);
  };

  return (
    <section
      aria-labelledby="studio-start-title"
      className={cn("absolute inset-0 z-20 overflow-y-auto bg-background/95 backdrop-blur-sm", className)}
    >
      <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col px-4 py-6 sm:px-6 lg:py-10">
        <div className="flex items-center justify-between gap-3">
          {step === "reference" ? (
            <Button type="button" variant="ghost" size="sm" className="-ms-2" onClick={() => setStep("type")}>
              <ArrowLeft className="rtl:rotate-180" />
              {t("start.back")}
            </Button>
          ) : (
            <p className="text-[13px] font-medium text-electric">{t("start.label")}</p>
          )}
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-muted-foreground">
              {fill(t("start.step"), { n: step === "type" ? 1 : 2 })}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={done}>
              {t("start.skip")}
            </Button>
          </div>
        </div>

        {step === "type" ? (
          <>
            <header className="mt-6 grid items-center gap-6 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_380px]">
              <div className="max-w-2xl">
              <h1
                id="studio-start-title"
                ref={heading}
                tabIndex={-1}
                // A focus target for the step change, not a control: no focus ring.
                style={{ outline: "none" }}
                className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
              >
                {t("start.title")}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{t("start.subtitle")}</p>
              </div>
              {/* Desktop only: on phones the four type cards must fit one screen. */}
              <FeatureScene scene="cabin" className="max-lg:hidden" />
            </header>

            <TypeCards onPick={chooseType} />

            <div className="mt-auto flex justify-center pt-8">
              <Button type="button" variant="link" size="sm" className="text-muted-foreground" onClick={goPro}>
                <DraftingCompass aria-hidden />
                {t("start.pro")}
                <ArrowRight className="rtl:rotate-180" aria-hidden />
              </Button>
            </div>
          </>
        ) : (
          <>
            <header className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between lg:mt-8">
              <div className="max-w-2xl">
                <h1
                  id="studio-start-title"
                  ref={heading}
                  tabIndex={-1}
                  style={{ outline: "none" }}
                  className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
                >
                  {t("start.refsTitle")}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {t("start.refsSubtitle")}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start sm:self-auto"
                onClick={() => {
                  startFromScratch();
                  done();
                }}
              >
                <Sparkles aria-hidden />
                {t("refs.scratch")}
              </Button>
            </header>

            <div className="mt-6">
              <ReferenceGrid
                gridClassName="sm:grid-cols-2 lg:grid-cols-3"
                chipsClassName="-mx-4 px-4 sm:-mx-6 sm:px-6"
                showScratch={false}
                onUse={(model) => {
                  applyModel(model);
                  done();
                }}
                onScratch={() => {
                  startFromScratch();
                  done();
                }}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function TypeCards({ onPick }: { onPick: (type: ElevatorType) => void }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const nameOf = useLocalizedName();
  const profiles = useCabinDesignStore((s) => s.profiles) ?? FALLBACK_PROFILES;

  return (
    <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:mt-8 lg:grid-cols-4">
      {ELEVATOR_TYPES.map(({ id, icon: Icon, label }) => {
        const profile = profiles.find((p) => p.code === id);
        const d = profile?.defaults;
        const name = profile ? nameOf(profile) : t(label);
        const description = profile ? (locale === "ar" ? profile.descriptionAr || profile.description : profile.description) : "";
        return (
          <li key={id}>
            <button
              type="button"
              onClick={() => onPick(id)}
              className="group flex h-full w-full flex-col items-start gap-3 rounded-lg border border-border bg-card p-4 text-start shadow-xs transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-4 sm:p-5"
            >
              <span className="flex w-full items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-primary sm:size-11">
                  <Icon className="size-5" aria-hidden />
                </span>
                {/* Phones: the name sits beside the icon, so four cards fit on one screen. */}
                <span className="flex-1 text-base font-semibold text-foreground">
                  <span className="sm:hidden">{name}</span>
                </span>
                <ChevronRight
                  className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                  aria-hidden
                />
              </span>
              <span className="space-y-1">
                <span className="block text-base font-semibold text-foreground max-sm:hidden">{name}</span>
                {description && <span className="block text-sm leading-relaxed text-muted-foreground">{description}</span>}
              </span>
              {d && (
                <span className="mt-auto flex w-full items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                  <span className="text-muted-foreground">{t("start.typical")}</span>
                  <span className="flex items-center gap-1 font-medium text-foreground">
                    <span dir="ltr" className="tabular-nums">
                      {d.widthMm} × {d.depthMm}
                    </span>
                    {t("unit.mm")}
                    <span aria-hidden className="text-muted-foreground">
                      ·
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      {d.ratedLoadKg}
                    </span>
                    {t("unit.kg")}
                  </span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
