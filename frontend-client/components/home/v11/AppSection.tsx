"use client";

/**
 * «مونترا في جيبك» (design canvas): the two apps as two cards, each its phone
 * picture, who it is for and «حمّل التطبيق». Desktop: picture beside the
 * words; phones: the canvas's two compact cards side by side.
 *
 * «حمّل التطبيق» goes to /download/<app>, which serves the store listing once
 * configured, else the newest Android build. An App Store link shows under
 * the customer card when NEXT_PUBLIC_APP_IOS_URL is set.
 */
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PhoneArt } from "./DesignArt";
import { useHomeCopy } from "@/lib/i18n/home";
import { cn } from "@/lib/utils";
import { Band, SectionHead, goClass } from "./parts";

const IOS = process.env.NEXT_PUBLIC_APP_IOS_URL?.trim() || "";

export function AppSection() {
  const c = useHomeCopy();
  const Arrow = c.ar ? ChevronLeft : ChevronRight;
  const apps = [
    { key: "customer", title: c.app.customerTitle, body: c.app.customerBody, short: c.app.customerShort, ios: IOS },
    { key: "business", title: c.app.businessTitle, body: c.app.businessBody, short: c.app.businessShort, ios: "" },
  ] as const;
  return (
    <Band id="app" labelledBy="app-title" className="bg-background">
      <SectionHead id="app-title" title={c.app.title} lead={c.app.lead} />
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 lg:gap-5">
        {apps.map((a) => (
          <li
            key={a.key}
            className="flex min-w-0 flex-col items-center gap-2 rounded-lg bg-card p-3 text-center shadow-1 lg:flex-row lg:items-center lg:gap-5 lg:p-6 lg:text-start"
          >
            <PhoneArt kind={a.key} className="h-auto w-[84px] shrink-0 lg:w-[120px]" />
            <div className="flex min-w-0 flex-1 flex-col items-center gap-2 self-stretch lg:items-start lg:gap-3">
              <h3 className="m-0 text-sm font-bold leading-normal lg:text-xl">{a.title}</h3>
              <p className="m-0 text-xs leading-relaxed text-muted-foreground lg:hidden">{a.short}</p>
              <p className="m-0 hidden text-[15px] leading-[1.7] text-muted-foreground lg:block">{a.body}</p>
              <a
                href={`/download/${a.key}`}
                data-testid={`app-download-${a.key}`}
                className="focus-ring press group mt-auto inline-flex h-11 items-center justify-center gap-2 self-stretch rounded-md bg-ink px-5 text-[13px] font-semibold text-ink-foreground lg:mt-0 lg:h-12 lg:self-start lg:text-[15px]"
              >
                {c.app.download}
                <Arrow aria-hidden className={cn(goClass, "hidden size-[18px] lg:block")} strokeWidth={2} />
              </a>
              <span className="text-xs text-muted-foreground">
                {c.app.androidNote}
                {a.ios ? (
                  <>
                    {" · "}
                    <Link href={a.ios} target="_blank" rel="noopener noreferrer" className="font-semibold text-action-text">
                      App Store
                    </Link>
                  </>
                ) : null}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </Band>
  );
}
