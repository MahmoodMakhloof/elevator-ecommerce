"use client";

/**
 * «أسئلة شائعة»: native <details> (works without JS, crawlable, keyboard and
 * screen-reader friendly). Same entries as the FAQPage JSON-LD in app/page.tsx
 * (lib/home/faq.ts). Under the list, the two ways to ask a person or the
 * assistant; WhatsApp only when a number is configured.
 */
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useManagedMarket, useSiteConfig } from "@/components/providers/site-config-provider";
import { openChat } from "@/lib/chat/open";
import { homeFaq } from "@/lib/home/faq";
import { useHomeCopy } from "@/lib/i18n/home";
import { whatsappHref } from "@/lib/site-config";
import { EmergencyNote } from "./MarketSections";
import { Band } from "./parts";

export function FaqSection() {
  const c = useHomeCopy();
  const managed = useManagedMarket();
  const config = useSiteConfig();
  const wa = whatsappHref(config.contact.whatsapp, c.faq.waMessage);
  const l = c.locale;
  return (
    <Band id="faq" labelledBy="faq-title" className="bg-card">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12">
        <div className="flex flex-col items-start gap-4">
          <h2 id="faq-title" className="m-0 text-[24px] font-bold leading-[1.35] lg:text-[32px]">
            {c.faq.title}
          </h2>
          <p className="m-0 text-[15px] text-muted-foreground">{c.faq.more}</p>
          <div className="flex flex-wrap gap-x-6">
            <button
              type="button"
              onClick={() => openChat()}
              className="focus-ring -my-2 inline-flex min-h-11 items-center rounded-xs text-sm font-semibold text-action-text underline-offset-4 hover:underline"
            >
              {c.faq.assistant}
            </button>
            {wa ? (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring -my-2 inline-flex min-h-11 items-center rounded-xs text-sm font-semibold text-action-text underline-offset-4 hover:underline"
              >
                {c.faq.whatsapp}
              </a>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col">
          {homeFaq(managed).map((f) => (
            <details key={f.id} className="group border-b border-divider first:border-t">
              <summary className="focus-ring flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-xs py-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
                <h3 className="m-0 text-[15px] font-semibold leading-[1.5]">{f.q[l]}</h3>
                <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" strokeWidth={1.75} />
              </summary>
              <div className="flex flex-col items-start gap-2 pb-4">
                <p className="m-0 max-w-[60ch] text-[15px] leading-[1.7] text-muted-foreground">{f.a[l]}</p>
                {f.link ? (
                  <Link href={f.link.href} className="focus-ring -my-2 inline-flex min-h-11 items-center rounded-xs text-sm font-semibold text-action-text underline-offset-4 hover:underline">
                    {f.link[l]}
                  </Link>
                ) : null}
              </div>
            </details>
          ))}
        </div>
      </div>
      <EmergencyNote />
    </Band>
  );
}
