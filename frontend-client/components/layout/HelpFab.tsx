"use client";

/**
 * One floating «مساعدة» button (owner feedback 2026-12-07; a 40px circle on
 * phones, the labelled pill from sm up): it replaces the
 * stacked WhatsApp and assistant bubbles, which covered the footer logo and
 * tagline on phones and whose notification dot sat on the text.
 *
 *  - A tap opens two actions above it: the Montra assistant (the lazy chat
 *    panel, lib/chat/open) and WhatsApp (only when a number is configured).
 *    With no WhatsApp number the button opens the assistant directly.
 *  - It sits at the inline end (the left on Arabic pages, away from the start
 *    edge where Arabic text and the footer logo begin), 16px above the bottom
 *    tab bar and any page action bar, which already include the safe-area
 *    inset (--bottom-nav-h, --page-bar-h in globals.css).
 *  - It hides while any dialog is on screen: the menu drawer, sheets, modals
 *    and the chat panel itself.
 *  - The layout pads the page by --fab-clearance so the last lines of every
 *    page, the footer included, can scroll clear of it.
 */
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bot, LifeBuoy, X } from "lucide-react";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { openChat } from "@/lib/chat/open";
import { useI18n } from "@/lib/i18n";
import { whatsappHref } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import { helpFabMode } from "./chrome";

/** True while a dialog (drawer, sheet, modal, the chat panel) is visible. */
function useDialogOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const shown = [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].some(
        (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden",
      );
      setOpen(shown);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["role", "data-state", "hidden"] });
    check();
    return () => {
      mo.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return open;
}

export function HelpFab() {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const { contact } = useSiteConfig();
  const wa = whatsappHref(
    contact.whatsapp,
    ar ? "السلام عليكم، أريد الاستفسار عن قطع غيار مصاعد." : "Hello, I'd like to ask about elevator spare parts.",
  );
  const [expanded, setExpanded] = useState(false);
  const dialogOpen = useDialogOpen();
  const mode = helpFabMode(usePathname());
  const root = useRef<HTMLDivElement>(null);

  // Close on Escape and on a tap anywhere else.
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setExpanded(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [expanded]);

  if (dialogOpen || mode === "none") return null;

  const label = ar ? "مساعدة" : "Help";
  const assistant = ar ? "اسأل مساعد مونترا" : "Ask Montra's assistant";
  const whatsapp = ar ? "واتساب" : "WhatsApp";
  const action =
    "focus-ring press flex h-12 items-center gap-3 rounded-full bg-card pe-5 ps-2 text-[15px] font-semibold text-foreground shadow-3";

  return (
    <div
      ref={root}
      data-testid="help-fab"
      className={cn(
        "fixed bottom-[calc(var(--bottom-nav-h)+var(--page-bar-h)+0.75rem)] end-3 z-30 flex flex-col items-end gap-3 lg:bottom-6 lg:end-6",
        // Phones: only on the browse pages that have room for it (helpFabMode).
        mode === "desktop" && "max-lg:hidden",
      )}
    >
      {expanded ? (
        // A light scrim so the two actions do not compete with the text behind them.
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => setExpanded(false)}
          className="fixed inset-0 -z-10 cursor-default bg-foreground/20"
        />
      ) : null}
      {expanded ? (
        <ul id="help-fab-actions" className="m-0 flex list-none flex-col items-end gap-2 p-0">
          <li className="v2-rise" style={{ ["--i" as string]: 1 }}>
            <button
              type="button"
              className={action}
              onClick={() => {
                setExpanded(false);
                openChat();
              }}
            >
              <span aria-hidden className="grid size-9 place-items-center rounded-full bg-action text-action-foreground">
                <Bot className="size-5" strokeWidth={1.75} />
              </span>
              {assistant}
            </button>
          </li>
          {wa ? (
            <li className="v2-rise" style={{ ["--i" as string]: 0 }}>
              <a href={wa} target="_blank" rel="noopener noreferrer" className={action} onClick={() => setExpanded(false)}>
                <span aria-hidden className="grid size-9 place-items-center rounded-full bg-success text-success-foreground">
                  <WhatsAppIcon className="size-5" />
                </span>
                {whatsapp}
              </a>
            </li>
          ) : null}
        </ul>
      ) : null}
      <button
        type="button"
        aria-label={label}
        aria-expanded={wa ? expanded : undefined}
        aria-controls={wa && expanded ? "help-fab-actions" : undefined}
        onClick={() => (wa ? setExpanded((v) => !v) : openChat())}
        className="focus-ring press flex size-10 items-center justify-center gap-2 rounded-full bg-action sm:h-12 text-[15px] font-semibold text-action-foreground shadow-3 hover:bg-action-hover sm:w-auto sm:pe-4 sm:ps-3"
      >
        {expanded ? <X aria-hidden className="size-5" strokeWidth={1.75} /> : <LifeBuoy aria-hidden className="size-5" strokeWidth={1.75} />}
        {/* Phones: a 40px circle (it covers the least); the word from sm up. */}
        <span className="hidden sm:inline">{label}</span>
      </button>
    </div>
  );
}
