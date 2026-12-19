"use client";

/**
 * The apps, in one quiet band. Store links come from the build environment
 * (NEXT_PUBLIC_APP_IOS_URL, NEXT_PUBLIC_APP_ANDROID_URL); until they are set,
 * the band says the apps are coming instead of showing dead badges.
 *
 * The whole band is hidden unless NEXT_PUBLIC_SHOW_APP_SECTION=true (off by
 * default): turn it on together with the store links once the apps are live.
 */
import { Smartphone } from "lucide-react";
import { PhoneArt } from "./DesignArt";
import { useHomeCopy } from "@/lib/i18n/home";
import { Band } from "./parts";

const IOS = process.env.NEXT_PUBLIC_APP_IOS_URL?.trim() || "";
const ANDROID = process.env.NEXT_PUBLIC_APP_ANDROID_URL?.trim() || "";

const SHOW = process.env.NEXT_PUBLIC_SHOW_APP_SECTION === "true";

const STORE =
  "focus-ring press inline-flex h-12 items-center justify-center rounded-md border border-border-strong bg-card px-5 text-[15px] font-semibold text-foreground hover:border-action hover:text-action-text";

export function AppSection() {
  const c = useHomeCopy();
  if (!SHOW) return null;
  return (
    <Band labelledBy="app-title">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <span aria-hidden className="hidden shrink-0 items-end gap-3 lg:flex">
            <PhoneArt kind="customer" className="h-40 w-auto" />
            <PhoneArt kind="business" className="h-32 w-auto" />
          </span>
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-md bg-action-soft text-action-text lg:hidden">
            <Smartphone className="size-6" strokeWidth={1.75} />
          </span>
          <div className="flex max-w-2xl flex-col gap-2">
            <h2 id="app-title" className="m-0 text-[24px] font-bold leading-[1.35] lg:text-[32px]">
              {c.app.title}
            </h2>
            <p className="m-0 text-base leading-[1.7] text-muted-foreground">{c.app.body}</p>
          </div>
        </div>
        {IOS || ANDROID ? (
          <div className="flex flex-col gap-3 sm:flex-row">
            {IOS ? (
              <a href={IOS} target="_blank" rel="noopener noreferrer" className={STORE}>
                {c.app.ios}
              </a>
            ) : null}
            {ANDROID ? (
              <a href={ANDROID} target="_blank" rel="noopener noreferrer" className={STORE}>
                {c.app.android}
              </a>
            ) : null}
          </div>
        ) : (
          <p className="m-0 text-[15px] font-medium text-muted-foreground lg:max-w-xs">
            {c.app.soon} <bdi dir="ltr">App Store</bdi> {c.app.and} <bdi dir="ltr">Google Play</bdi>.
          </p>
        )}
      </div>
    </Band>
  );
}
