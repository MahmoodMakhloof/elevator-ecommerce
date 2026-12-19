"use client";

import { useEffect, useState, useRef } from "react";
import { Check, Image as ImageIcon, X } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { PartCard } from "./PartCard";
import { useCartStore } from "@/lib/store/cart.store";
import type { ChatTurn, ChatPart, ChatAction } from "@/lib/chat/types";
import type { Item } from "@/lib/types";
import { EMPTY_CHAT_MEMORY, nextMemory, sendableTurns, sendStart, type ChatMemory } from "@/lib/chat/memory";
import { downscaleImage } from "@/lib/chat/image";
import { OPEN_CHAT_EVENT, takePendingOpen, takePendingMessage } from "@/lib/chat/open";
import { useAuthStore } from "@/lib/store/auth.store";
import { useChatCopy } from "@/lib/chat/copy";
import type { ChatActionResult, ChatCard } from "@/lib/chat/types";
import { ChatCards } from "./ChatCards";
import { RichText } from "./RichText";

interface DisplayMessage extends ChatTurn {
  parts?: ChatPart[];
  actions?: ChatAction[];
  cards?: ChatCard[];
  imagePreview?: string;
  /** Client-only failure bubble; never sent to the server. */
  isError?: true;
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [memory, setMemory] = useState<ChatMemory>(EMPTY_CHAT_MEMORY);
  const addItem = useCartStore((s) => s.addItem);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const copy = useChatCopy();
  const signedIn = useAuthStore((s) => !!s.user);
  const cartItems = useCartStore((s) => s.items);
  const removeItem = useCartStore((s) => s.removeItem);
  const endRef = useRef<HTMLDivElement>(null);

  // What the assistant may act on: UI language + this device's cart (re-priced on the server).
  const agentContext = () => ({
    locale: copy.locale,
    cart: signedIn ? cartItems.map((ci) => ({ itemId: ci.item.id, quantity: ci.quantity })) : [],
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, loading]);

  // "اسأل مساعد مونترا" buttons elsewhere on the page open the panel through
  // a window event; a click before this widget mounted is picked up here.
  // openChat(message) also asks that message as the visitor's first question.
  const [queued, setQueued] = useState<string | null>(null);
  useEffect(() => {
    if (takePendingOpen()) {
      setQueued(takePendingMessage() ?? null);
      setOpen(true);
    }
    const onOpen = () => {
      takePendingOpen(); // clear the flag so a later remount does not reopen on its own
      setQueued(takePendingMessage() ?? null);
      setOpen(true);
    };
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
  }, []);

  const applyAction = async (action: ChatAction) => {
    const item = (await apiClient.getItem(action.itemId)) as Item;
    addItem(item, action.quantity, undefined, action.price);
    setConfirmed((c) => ({ ...c, [action.itemId]: true }));
  };

  // add_to_cart is a low-risk write the user asked for: applied at once and reported on the card.
  const applyActions = (actions?: ChatAction[]) => {
    for (const a of actions ?? []) {
      if (a.type === "add_to_cart") void applyAction(a).catch(() => undefined);
    }
  };

  /** A confirm card was answered: show the server's result as a new assistant bubble. */
  const onActionResult = (r: ChatActionResult) => {
    for (const id of r.cart?.removeItemIds ?? []) removeItem(id);
    if (r.status === "DONE") setMessages((prev) => [...prev, { role: "model", text: r.message, cards: r.cards }]);
  };

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text || loading) return;
    const all: ChatTurn[] = [...sendableTurns(messages), { role: "user", text }];
    // Turns the server's summary already covers are not sent again.
    const sentFrom = sendStart(all.length, memory);
    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const res = await apiClient.sendChatMessage(all.slice(sentFrom), conversationId, memory, agentContext());
      setMessages((prev) => [...prev, { role: "model", text: res.reply, parts: res.parts, actions: res.actions, cards: res.cards }]);
      applyActions(res.actions);
      setConversationId(res.conversationId);
      setMemory((m) => nextMemory(m, sentFrom, res));
    } catch {
      setMessages((prev) => [...prev, { role: "model", text: copy.error, isError: true }]);
    } finally {
      setLoading(false);
    }
  };

  // A question queued by openChat(message) is sent once the panel is open and idle.
  useEffect(() => {
    if (!open || !queued || loading) return;
    setQueued(null);
    void send(queued);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- send reads the latest state on each render
  }, [open, queued, loading]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || loading) return;
    const preview = URL.createObjectURL(file);
    const caption = input.trim();
    const all: ChatTurn[] = [...sendableTurns(messages), { role: "user", text: caption }];
    const sentFrom = sendStart(all.length, memory);
    const history = all.slice(sentFrom, -1);
    setMessages((prev) => [...prev, { role: "user", text: caption || copy.photo, imagePreview: preview }]);
    setInput("");
    setLoading(true);
    try {
      const blob = await downscaleImage(file);
      const res = await apiClient.sendChatImage(blob, caption, history, conversationId, memory, agentContext());
      setMessages((prev) => [...prev, { role: "model", text: res.reply, parts: res.parts, actions: res.actions, cards: res.cards }]);
      applyActions(res.actions);
      setConversationId(res.conversationId);
      setMemory((m) => nextMemory(m, sentFrom, res));
    } catch {
      setMessages((prev) => [...prev, { role: "model", text: copy.imageError, isError: true }]);
    } finally {
      setLoading(false);
    }
  };

  // Closed: nothing here. The one floating «مساعدة» button (components/layout/
  // HelpFab) opens the panel through openChat(); it hides while this panel,
  // a role="dialog", is on screen, and the panel opens in its corner.
  if (!open) return null;

  return (
    <div dir={copy.dir} role="dialog" aria-label={copy.title} className="fixed bottom-[calc(var(--bottom-nav-h)+var(--page-bar-h)+1rem)] end-4 z-30 flex h-[min(36rem,calc(100dvh-var(--bottom-nav-h)-var(--page-bar-h)-6rem))] w-[min(24rem,calc(100vw-2rem))] lg:bottom-6 lg:end-6 flex-col rounded-xl border border-border bg-popover text-popover-foreground shadow-lg">
      <div className="flex items-center justify-between border-b border-border p-3">
        <span className="font-semibold">{copy.title}</span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={copy.close}
          className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{signedIn ? copy.empty : copy.emptyGuest}</p>
            {signedIn && (
              <div className="flex flex-wrap gap-2">
                {copy.quick.map((q) => (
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
            )}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-end" : "text-start"}>
            <div className={`inline-block max-w-[85%] whitespace-pre-line rounded-lg px-3 py-2 text-start text-sm ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              {m.role === "model" && !m.isError ? <RichText text={m.text} /> : m.text}
            </div>
            {m.imagePreview && (
              <img src={m.imagePreview} alt={copy.photo} className="mt-1 max-h-32 rounded-md border border-border" />
            )}
            {m.parts && m.parts.length > 0 && (
              <div className="mt-2 space-y-2">
                {m.parts.map((p) => <PartCard key={p.itemId} part={p} />)}
              </div>
            )}
            {m.actions && m.actions.length > 0 && (
              <div className="mt-2 space-y-1">
                {m.actions.map((a) => (
                  <button
                    key={a.itemId}
                    type="button"
                    disabled={confirmed[a.itemId]}
                    onClick={() => applyAction(a)}
                    className="min-h-11 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-50"
                  >
                    {confirmed[a.itemId] ? <><Check aria-hidden className="size-4" strokeWidth={1.75} />{copy.addedToCart}</> : copy.addToCart}
                  </button>
                ))}
              </div>
            )}
            {m.cards && m.cards.length > 0 && <ChatCards cards={m.cards} onActionResult={onActionResult} />}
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
        <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={loading}
          aria-label={copy.attach}
          className="grid min-h-11 min-w-11 place-items-center rounded-md border border-border px-2 text-sm disabled:opacity-50"
        >
          <ImageIcon aria-hidden className="size-5" strokeWidth={1.75} />
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder={copy.placeholder}
          aria-label={copy.placeholder}
          className="min-h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <button type="button" onClick={() => send()} disabled={loading} className="min-h-11 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50">
          {copy.send}
        </button>
      </div>
    </div>
  );
}
