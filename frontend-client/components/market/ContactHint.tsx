"use client";

import { Info } from "lucide-react";
import { useMarket } from "./shared";

/**
 * A rough client-side twin of the server masking (backend/src/open-market/contact-mask.ts):
 * 9+ digits (Western or Arabic-Indic, spaces/hyphens allowed), an e-mail, or a WhatsApp/Telegram link.
 * The server is the one that masks; this only decides whether to show the hint.
 */
export function looksLikeContact(text: string | null | undefined): boolean {
  if (!text) return false;
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text)) return true;
  if (/wa\.me|whatsapp\.com|t\.me\/|tel:/i.test(text)) return true;
  return /(?:\+|00)?[0-9٠-٩۰-۹](?:[\s()\-]{0,3}[0-9٠-٩۰-۹]){8,}/.test(text);
}

/** Gentle note under a composer when the text seems to contain a phone number or link. */
export function ContactHint({ text, side }: { text: string | null | undefined; side: "customer" | "trader" }) {
  const { L } = useMarket();
  if (!looksLikeContact(text)) return null;
  return (
    <p className="flex items-start gap-1.5 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <Info className="mt-0.5 size-3.5 shrink-0" />
      {side === "customer"
        ? L(
            "لا داعي لكتابة رقمك: سيظهر للتجار مخفيًا. يصلك التاجر عبر عرضه، وأنت من يقرر التواصل بزر «تواصل».",
            "No need to type your number: traders will see it hidden. You decide whom to contact with the Contact button.",
          )
        : L(
            "أرقام الهاتف والروابط تظهر للعميل مخفية حتى يضغط «تواصل»، فيصله رقمك تلقائيًا.",
            "Phone numbers and links are hidden from the customer until they tap Contact, which shares your number anyway.",
          )}
    </p>
  );
}
