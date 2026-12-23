"use client";

/**
 * «مساعد مونترا» in the trader portal. Same assistant and cards as the
 * storefront widget: it reads the business inbox, summarizes requests,
 * prepares offers (sent only after «تأكيد») and lists shop / cabin orders.
 * Team members act for the business they chose (X-Business-Id, sent by the
 * API client), within their role. Links open portal pages.
 * Desktop: a floating button. Phones and tablets: the top bar's button (openAssistant), so
 * nothing floats over the rows' own actions, and a full-width sheet above the tab bar.
 */
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { hasStickyBar } from "@/components/shell/nav-config";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { useAssistantCopy } from "@/lib/chat/copy";
import { onOpenAssistant } from "@/lib/chat/open";
import type { ChatActionResult, ChatCard, ChatTurn } from "@/lib/chat/types";
import { AssistantCards } from "./AssistantCards";
import { RichText } from "./RichText";

interface Msg extends ChatTurn {
  cards?: ChatCard[];
  isError?: true;
}

/** The server keeps the transcript of signed-in users; the last turns are enough to send. */
const SENT_TURNS = 14;

export function AssistantWidget() {
  const copy = useAssistantCopy();
  const pathname = usePathname();
  // A cabin factory sees cabin chips, a parts supplier shop chips (never the other audience's).
  const isFactory = useAuthStore((st) => st.portalRole() === "CABIN_MANUFACTURER");
  const quick = isFactory ? copy.quickFactory : copy.quickSupplier;
  const emptyText = isFactory ? copy.emptyFactory : copy.empty;
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => onOpenAssistant(() => setOpen(true)), []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, loading]);

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim().slice(0, 2000);
    if (!text || loading) return;
    const turns: ChatTurn[] = [...messages.filter((m) => !m.isError).map((m) => ({ role: m.role, text: m.text.slice(0, 2000) })), { role: "user" as const, text }].slice(-SENT_TURNS);
    if (turns[0]?.role === "model") turns.shift();
    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const res = await apiClient.sendChatMessage(turns, conversationId, copy.locale);
      setMessages((prev) => [...prev, { role: "model", text: res.reply, cards: res.cards }]);
      if (res.conversationId) setConversationId(res.conversationId);
    } catch {
      setMessages((prev) => [...prev, { role: "model", text: copy.error, isError: true }]);
    } finally {
      setLoading(false);
    }
  };

  const onActionResult = (r: ChatActionResult) => {
    if (r.status === "DONE") setMessages((prev) => [...prev, { role: "model", text: r.message, cards: r.cards }]);
  };

  if (!open) {
    // Quote form, order detail, quick-edit and chat have a sticky primary action: no floating button over it.
    if (hasStickyBar(pathname)) return null;
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={copy.open}
        className="fixed bottom-6 end-6 z-30 hidden h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none lg:flex"
      >
        <MessageCircle className="h-6 w-6" aria-hidden />
      </button>
    );
  }

  return (
    <div
      dir={copy.dir}
      role="dialog"
      aria-label={copy.title}
      className="fixed inset-x-0 bottom-0 top-16 z-50 flex flex-col rounded-t-xl border border-border bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground shadow-lg lg:inset-x-auto lg:bottom-6 lg:end-6 lg:top-auto lg:z-30 lg:h-[min(38rem,calc(100dvh-3rem))] lg:w-[26rem] lg:rounded-xl lg:pb-0"
    >
      <div className="flex items-center justify-between border-b border-border p-3">
        <span className="font-semibold">{copy.title}</span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={copy.close}
          className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{emptyText}</p>
            <div className="flex flex-wrap gap-2">
              {quick.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  className="min-h-11 rounded-full border border-border px-3 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-end" : "text-start"}>
            <div
              className={`inline-block max-w-[85%] rounded-lg px-3 py-2 text-start text-sm ${
                m.isError ? "bg-destructive-soft text-destructive" : m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
              }`}
            >
              {m.role === "model" && !m.isError ? <RichText text={m.text} /> : <span className="whitespace-pre-line">{m.text}</span>}
            </div>
            {m.cards && m.cards.length > 0 && <AssistantCards cards={m.cards} onActionResult={onActionResult} />}
          </div>
        ))}
        {loading && (
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {copy.typing}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex gap-2 border-t border-border p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder={copy.placeholder}
          aria-label={copy.placeholder}
          maxLength={2000}
          className="min-h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => send()}
          disabled={loading}
          className="min-h-11 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50"
        >
          {copy.send}
        </button>
      </div>
    </div>
  );
}
