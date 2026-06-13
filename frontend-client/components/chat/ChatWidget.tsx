"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import { PartCard } from "./PartCard";
import { useCartStore } from "@/lib/store/cart.store";
import type { ChatTurn, ChatPart, ChatAction } from "@/lib/chat/types";
import type { Item } from "@/lib/types";

interface DisplayMessage extends ChatTurn {
  parts?: ChatPart[];
  actions?: ChatAction[];
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const addItem = useCartStore((s) => s.addItem);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});

  const applyAction = async (action: ChatAction) => {
    const item = (await apiClient.getItem(action.itemId)) as Item;
    addItem(item, action.quantity, action.supplierId ?? undefined, action.price);
    setConfirmed((c) => ({ ...c, [action.itemId]: true }));
  };

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const history: ChatTurn[] = [...messages.map((m) => ({ role: m.role, text: m.text })), { role: "user", text }];
    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const res = await apiClient.sendChatMessage(history);
      setMessages((prev) => [...prev, { role: "model", text: res.reply, parts: res.parts, actions: res.actions }]);
    } catch {
      setMessages((prev) => [...prev, { role: "model", text: "حصل خطأ، حاول تاني." }]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 left-6 z-50 rounded-full bg-primary p-4 text-primary-foreground shadow-lg"
        aria-label="افتح المساعد"
      >
        💬
      </button>
    );
  }

  return (
    <div dir="rtl" className="fixed bottom-6 left-6 z-50 flex h-[32rem] w-80 flex-col rounded-xl border border-border bg-background shadow-2xl">
      <div className="flex items-center justify-between border-b border-border p-3">
        <span className="font-semibold">مساعد قطع الغيار</span>
        <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق">✕</button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 && (
          <p className="text-sm text-muted-foreground">اوصف العطل أو القطعة اللي محتاجها وأنا هساعدك.</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-left" : "text-right"}>
            <div className={`inline-block max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              {m.text}
            </div>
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
                    className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
                  >
                    {confirmed[a.itemId] ? "تمت الإضافة ✓" : "أكّد الإضافة للسلة"}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && <p className="text-xs text-muted-foreground">بيكتب...</p>}
      </div>

      <div className="flex gap-2 border-t border-border p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="اكتب رسالتك..."
          className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="button" onClick={send} disabled={loading} className="rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50">
          إرسال
        </button>
      </div>
    </div>
  );
}
