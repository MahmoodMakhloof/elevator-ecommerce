"use client";

/**
 * One managed-market conversation: bubbles, a composer, private photos, a note when a number was masked.
 * The customer sees «تاجر #N», the trader sees «العميل»; nobody sees the other side's name or contact details.
 * Live over the socket, with REST polling as the fallback (useThreadChat). Arabic first (the copy is local
 * so the same file serves the storefront and the trader portal).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ImagePlus, Loader2, Send, ShieldAlert, WifiOff } from "lucide-react";
import { toast } from "react-hot-toast";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/lib/i18n/context";
import { supplierSystemText } from "@/lib/market-chat/system-copy";
import { useThreadChat } from "@/lib/market-chat/use-thread-chat";
import type { ChatApi, ChatMessage } from "@/lib/market-chat/types";

const COPY = {
  placeholder: "اكتب رسالتك…",
  send: "إرسال",
  photo: "إرفاق صورة",
  older: "رسائل أقدم",
  empty: "ابدأ المحادثة. الدفع والتسليم بيتمّوا من هنا، وأرقام التليفونات والروابط بتتحجب.",
  closed: "المحادثة دي مقفولة دلوقتي.",
  offline: "الاتصال المباشر مقطوع، الرسائل بتتحدّث كل كام ثانية.",
  noPhone: "ماينفعش تبادل أرقام تليفونات أو روابط في المحادثة، بتظهر «[محجوب]».",
  loadFailed: "تعذّر فتح المحادثة",
  photoFailed: "تعذّر رفع الصورة",
  unread: "جديد",
};

function timeOf(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function Bubble({ m, mine, asSupplier }: { m: ChatMessage; mine: boolean; asSupplier: boolean }) {
  const i18n = useOptionalI18n();
  if (m.senderRole === "SYSTEM") {
    const body = asSupplier && i18n ? supplierSystemText(m.body, i18n.t.market.supplierSystem) : m.body;
    return (
      <li className="flex justify-center">
        <p className="flex max-w-[90%] items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          <ShieldAlert aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
          {body}
        </p>
      </li>
    );
  }
  return (
    <li className={cn("flex", mine ? "justify-start" : "justify-end")}>
      <div className={cn("max-w-[85%] rounded-lg px-3 py-2 text-sm leading-relaxed", mine ? "bg-action text-action-foreground" : "bg-card text-foreground shadow-1")}>
        {m.attachments.map((a) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={a.url} src={a.url} alt="" className="mb-2 max-h-64 w-full rounded-md object-cover" loading="lazy" />
        ))}
        {m.body ? <p dir="auto" className="whitespace-pre-wrap break-words">{m.body}</p> : null}
        <p className={cn("mt-1 text-xs", mine ? "text-action-foreground/80" : "text-muted-foreground")}>{timeOf(m.createdAt)}</p>
      </div>
    </li>
  );
}

export function ChatThread({
  api,
  threadId,
  apiUrl,
  app,
  mine,
  className,
  renderInvoice,
  toolbar,
}: {
  api: ChatApi;
  threadId: string;
  apiUrl: string;
  app: string;
  /** Which sender role is "me" (right/left alignment + colour). */
  mine: "CUSTOMER" | "TRADER";
  className?: string;
  /** Draws an INVOICE message (each app brings its own card); `refreshKey` changes whenever the chat gets a message. */
  renderInvoice?: (invoiceId: string, refreshKey: number) => ReactNode;
  /** Extra actions above the composer (the trader's «send invoice»). */
  toolbar?: ReactNode;
}) {
  const chat = useThreadChat(api, threadId, { apiUrl, app });
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photos, setPhotos] = useState<Array<{ url: string; signedUrl: string }>>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const open = chat.meta?.chatOpen !== false;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [chat.messages.length]);

  const submit = async () => {
    const t = text.trim();
    if ((!t && photos.length === 0) || sending) return;
    setSending(true);
    const r = await chat.send({ text: t, attachments: photos.map((p) => p.url) });
    setSending(false);
    if (r.ok) {
      setText("");
      setPhotos([]);
    } else toast.error(r.message);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const up = await api.uploadPhoto(file);
      setPhotos((cur) => [...cur, up].slice(0, 4));
    } catch {
      toast.error(COPY.photoFailed);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  if (chat.loading) return <p className="p-6 text-center text-sm text-muted-foreground">…</p>;
  if (chat.error) return <p role="alert" className="p-6 text-center text-sm text-destructive">{chat.error || COPY.loadFailed}</p>;

  return (
    <section className={cn("flex min-h-[60dvh] flex-1 flex-col gap-3", className)} aria-label={chat.meta?.counterpart}>
      {!chat.live ? (
        <p role="status" className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          <WifiOff aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
          {COPY.offline}
        </p>
      ) : null}
      <ol className="flex flex-1 flex-col gap-2 overflow-y-auto" aria-live="polite">
        {chat.hasMore ? (
          <li className="flex justify-center">
            <button type="button" onClick={() => void chat.loadMore()} className="focus-ring min-h-11 rounded-md px-3 text-[13px] font-semibold text-action-text">
              {COPY.older}
            </button>
          </li>
        ) : null}
        {chat.messages.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">{COPY.empty}</li> : null}
        {chat.messages.map((m) =>
          m.kind === "INVOICE" && m.invoiceId && renderInvoice ? (
            <div key={m.id} className="contents">{renderInvoice(m.invoiceId, chat.messages.length)}</div>
          ) : (
            <Bubble key={m.id} m={m} mine={m.senderRole === mine} asSupplier={mine === "TRADER"} />
          ),
        )}
        <div ref={endRef} />
      </ol>
      {open ? (
        <div className="flex flex-col gap-2">
          {photos.length > 0 ? (
            <ul className="flex gap-2">
              {photos.map((p) => (
                <li key={p.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.signedUrl} alt="" className="size-14 rounded-md object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
          {toolbar}
          <p className="text-xs text-muted-foreground">{COPY.noPhone}</p>
          <div className="flex items-end gap-2">
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
            <button
              type="button"
              aria-label={COPY.photo}
              disabled={uploading || photos.length >= 4}
              onClick={() => fileRef.current?.click()}
              className="focus-ring press grid size-11 shrink-0 place-items-center rounded-md border-[1.5px] border-border-strong bg-card text-foreground disabled:opacity-50"
            >
              {uploading ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <ImagePlus aria-hidden className="size-5" strokeWidth={1.75} />}
            </button>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submit();
                }
              }}
              rows={1}
              maxLength={2000}
              dir="auto"
              placeholder={COPY.placeholder}
              className="focus-ring min-h-11 flex-1 resize-none rounded-md border-[1.5px] border-border-strong bg-card px-3 py-3 text-sm"
            />
            <button
              type="button"
              aria-label={COPY.send}
              disabled={sending || (!text.trim() && photos.length === 0)}
              onClick={() => void submit()}
              className="focus-ring press grid size-11 shrink-0 place-items-center rounded-md bg-action text-action-foreground disabled:opacity-50"
            >
              <Send aria-hidden className="size-5 rtl:-scale-x-100" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      ) : (
        <p className="rounded-md bg-muted px-3 py-3 text-center text-sm text-muted-foreground">{COPY.closed}</p>
      )}
    </section>
  );
}
