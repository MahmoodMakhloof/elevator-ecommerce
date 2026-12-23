"use client";

/**
 * /r/<token> — a trader answers ONE part request from the signed link Montra sent (WhatsApp
 * button or notice): no account, no password. Photos, description and voice note, a price per
 * line, availability, a note and ONE send button; or «غير متوفر» with a reason. Same rules as
 * the apps (quota, PRO price, priority) because the API calls the same offer logic. At the end:
 * «حمّل التطبيق وتابع كل طلباتك». Plain fetch + native controls to stay light on a weak phone.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { useMarket } from "@/components/market/shared";
import { currencyLabel } from "@/components/v2/Price";
import {
  DECLINE_REASONS,
  LinkError,
  buildOffer,
  emptyForm,
  fetchLink,
  formFromOffer,
  sendDecline,
  sendOffer,
  type DeclineReason,
  type LinkState,
  type LinkView,
  type OfferForm,
} from "@/lib/market/trader-link";

const TRADER_WEB = (process.env.NEXT_PUBLIC_TRADER_URL || "https://trader.montralift.com").replace(/\/+$/, "");
const field = "focus-ring h-12 w-full rounded-md border-[1.5px] border-input bg-card px-3 text-[15px]";
const primary = "press focus-ring h-[52px] w-full rounded bg-action px-5 text-base font-bold text-action-foreground hover:bg-action-hover disabled:opacity-50";
const secondary = "press focus-ring h-12 w-full rounded border-[1.5px] border-border-strong bg-card px-4 text-[15px] font-semibold text-foreground hover:bg-surface disabled:opacity-50";

type Screen =
  | { kind: "loading" }
  | { kind: "error"; code: string; status: number }
  | { kind: "ready"; view: LinkView };

export function TraderLinkPage({ token }: { token: string }) {
  const { L, ar, name } = useMarket();
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const [form, setForm] = useState<OfferForm>(emptyForm());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [quota, setQuota] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<DeclineReason>("OUT_OF_STOCK");
  const [justSent, setJustSent] = useState<"OFFER" | "DECLINE" | null>(null);

  const load = useCallback(async () => {
    try {
      const view = await fetchLink(token);
      setScreen({ kind: "ready", view });
      if (view.request.myOffer) setForm(formFromOffer(view.request));
    } catch (e) {
      const err = e instanceof LinkError ? e : new LinkError("NETWORK", 0, "");
      setScreen({ kind: "error", code: err.code, status: err.status });
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const reasonLabel = useMemo(
    () => ({
      OUT_OF_STOCK: L("القطعة غير متوفرة عندي", "I do not have this part"),
      NOT_MY_CATEGORY: L("ليست من تخصصي", "Not my category"),
      PRICE_UNKNOWN: L("لا أستطيع تحديد السعر الآن", "I cannot price it right now"),
      OTHER: L("سبب آخر", "Other"),
    }),
    [L],
  );

  if (screen.kind === "loading") {
    return <Shell><p className="py-16 text-center text-muted-foreground">{L("جاري التحميل…", "Loading…")}</p></Shell>;
  }
  if (screen.kind === "error") {
    return <Shell><Dead code={screen.code} status={screen.status} onRetry={load} L={L} /></Shell>;
  }

  const { request: r, link, trader, appUrl } = screen.view;
  const editable = link.status === "EDITABLE";
  const done = link.status === "DONE";
  const lines = r.lines;
  const currency = currencyLabel(r.country.currency, ar);
  const where = [r.city, name(r.region), name(r.country)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(ar ? "، " : ", ");

  const applyState = (s: LinkState, what: "OFFER" | "DECLINE") => {
    setJustSent(what);
    setScreen((cur) => (cur.kind === "ready" ? { kind: "ready", view: { ...cur.view, link: s } } : cur));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const send = async () => {
    setProblem(null);
    setQuota(null);
    const built = buildOffer(r, form);
    if (built.ok === false) {
      setProblem(
        built.error === "NO_PRICE"
          ? L("اكتب سعر القطعة أولًا.", "Enter a price first.")
          : built.error === "BAD_PRICE"
            ? L("يجب أن يكون السعر رقمًا أكبر من صفر.", "The price must be a number above zero.")
            : L("اكتب عدد الأيام من 1 إلى 365.", "Enter days from 1 to 365."),
      );
      return;
    }
    setBusy(true);
    try {
      const out = await sendOffer(token, built.payload);
      applyState(out.link, "OFFER");
    } catch (e) {
      const err = e instanceof LinkError ? e : new LinkError("NETWORK", 0, "");
      if (err.status === 402) setQuota(err.message || L("وصلت للحد المجاني لهذا الشهر.", "You reached this month's free limit."));
      else if (["LINK_CLOSED", "LINK_EXPIRED", "LINK_INVALID", "LINK_USED"].includes(err.code)) await load();
      else setProblem(err.status === 0 ? L("لا يوجد اتصال بالإنترنت. حاول مرة أخرى.", "No connection. Try again.") : err.message || L("حدثت مشكلة. حاول مرة أخرى.", "Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    setProblem(null);
    setBusy(true);
    try {
      const out = await sendDecline(token, reason);
      applyState(out.link, "DECLINE");
    } catch (e) {
      const err = e instanceof LinkError ? e : new LinkError("NETWORK", 0, "");
      if (["LINK_CLOSED", "LINK_EXPIRED", "LINK_INVALID", "LINK_USED"].includes(err.code)) await load();
      else setProblem(err.message || L("حدثت مشكلة. حاول مرة أخرى.", "Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      <p className="text-[13px] text-muted-foreground">{L(`أهلاً ${trader.name}`, `Hello ${trader.name}`)}</p>
      <h1 className="mt-1 text-xl font-bold leading-snug text-foreground">{r.title}</h1>
      <p className="mt-1 text-[13px] text-muted-foreground">
        {[where, r.reference].filter(Boolean).join(" · ")}
      </p>

      {/* Request: photos, voice, text, lines. Contacts of the customer are masked by the API. */}
      <section className="mt-4 rounded-md border border-border bg-card p-4">
        {r.images.length > 0 && (
          <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {r.images.slice(0, 8).map((src) => (
              <a key={src} href={src} target="_blank" rel="noopener noreferrer" className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" loading="lazy" width={112} height={112} className="h-28 w-28 rounded-md border border-border object-cover" />
              </a>
            ))}
          </div>
        )}
        {r.voiceNoteUrl && (
          <audio controls preload="none" src={r.voiceNoteUrl} className="mb-3 w-full">
            {L("المتصفح لا يدعم تشغيل الصوت", "Audio is not supported")}
          </audio>
        )}
        {r.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground">{r.description}</p>}
        {r.customerNote && <p className="mt-2 whitespace-pre-line text-[14px] text-muted-foreground">{r.customerNote}</p>}
        {lines.length > 1 && (
          <ol className="mt-3 space-y-2 text-[14px]">
            {lines.map((l) => (
              <li key={l.no} className="rounded-md bg-surface p-3">
                <b>{l.no}. {l.name}</b> × {l.quantity}
                {l.unit ? ` ${l.unit}` : ""}
                {[l.brand, l.partNumber].filter(Boolean).length ? <span className="text-muted-foreground"> — {[l.brand, l.partNumber].filter(Boolean).join(" · ")}</span> : null}
                {l.notes && <div className="mt-1 text-muted-foreground">{l.notes}</div>}
              </li>
            ))}
          </ol>
        )}
        {lines.length === 1 && (
          <p className="mt-2 text-[14px] text-muted-foreground">
            {L("الكمية", "Quantity")}: {lines[0].quantity}
            {lines[0].unit ? ` ${lines[0].unit}` : ""}
            {[lines[0].brand, lines[0].partNumber].filter(Boolean).length ? ` — ${[lines[0].brand, lines[0].partNumber].filter(Boolean).join(" · ")}` : ""}
          </p>
        )}
      </section>

      {justSent === "OFFER" && (
        <p role="status" className="mt-4 rounded-md bg-success-soft p-3 text-[14px] font-semibold text-success">
          {L("وصل عرضك للعميل ✓", "Your offer was sent ✓")}
        </p>
      )}
      {justSent === "DECLINE" && (
        <p role="status" className="mt-4 rounded-md bg-surface-sunken p-3 text-[14px] font-semibold text-foreground">
          {L("سجّلنا أنها غير متوفرة. شكرًا لك.", "Noted, thank you.")}
        </p>
      )}

      {done ? (
        <p className="mt-4 rounded-md bg-surface p-3 text-[14px] text-foreground">
          {link.answered === "DECLINE"
            ? L("سجّلنا ردّك: غير متوفر.", "Your answer is recorded: not available.")
            : link.answered === "OFFER"
              ? L("عرضك وصل للعميل وانتهت مهلة التعديل.", "Your offer reached the customer and the edit window is over.")
              : L("انتهى استخدام هذا الرابط.", "This link has been used up.")}
        </p>
      ) : (
        <>
          {editable && link.editUntil && (
            <p className="mt-4 rounded-md bg-signal-soft p-3 text-[13px] text-signal-soft-foreground">
              {link.answered === "DECLINE"
                ? L("سجّلت «غير متوفر». إن غيّرت رأيك، أرسل سعرك حتى ", "You said not available. Changed your mind? Send a price until ")
                : L("أُرسل عرضك. يمكنك تعديله حتى ", "Your offer is sent. You can edit it until ")}
              {new Date(link.editUntil).toLocaleTimeString(ar ? "ar-EG-u-nu-latn" : "en-US", { hour: "2-digit", minute: "2-digit" })}
            </p>
          )}

          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <div className="space-y-3">
              {lines.map((l) => (
                <label key={l.no} className="block">
                  <span className="mb-1 block text-[14px] font-semibold text-foreground">
                    {lines.length > 1 ? `${l.no}. ${l.name}` : L("سعر الوحدة", "Unit price")} ({currency})
                  </span>
                  <input
                    className={field}
                    inputMode="decimal"
                    autoComplete="off"
                    dir="ltr"
                    value={form.prices[l.no] ?? ""}
                    onChange={(e) => setForm({ ...form, prices: { ...form.prices, [l.no]: e.target.value } })}
                    aria-label={`${l.name} (${currency})`}
                  />
                  {lines.length > 1 && (
                    <input
                      className={`${field} mt-2 h-10 text-[14px]`}
                      placeholder={L("ملاحظة على البند (اختياري)", "Line note (optional)")}
                      maxLength={300}
                      value={form.notes[l.no] ?? ""}
                      onChange={(e) => setForm({ ...form, notes: { ...form.notes, [l.no]: e.target.value } })}
                    />
                  )}
                </label>
              ))}
              {lines.length > 1 && (
                <p className="text-[13px] text-muted-foreground">{L("اكتب أسعار المتوفر عندك فقط، واترك الباقي فارغًا.", "Price only what you have; leave the rest empty.")}</p>
              )}
            </div>

            <fieldset>
              <legend className="mb-2 text-[14px] font-semibold text-foreground">{L("التوفر", "Availability")}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["now", "days"] as const).map((v) => (
                  <label
                    key={v}
                    className={`flex h-12 cursor-pointer items-center justify-center rounded-md border-[1.5px] text-[15px] font-semibold ${form.availability === v ? "border-action bg-action-soft text-action-text" : "border-border-strong bg-card text-foreground"}`}
                  >
                    <input type="radio" className="sr-only" name="availability" checked={form.availability === v} onChange={() => setForm({ ...form, availability: v })} />
                    {v === "now" ? L("متوفرة الآن", "Available now") : L("تحتاج أيامًا", "Needs days")}
                  </label>
                ))}
              </div>
              {form.availability === "days" && (
                <input
                  className={`${field} mt-2`}
                  inputMode="numeric"
                  dir="ltr"
                  placeholder={L("كم يومًا؟", "How many days?")}
                  value={form.days}
                  onChange={(e) => setForm({ ...form, days: e.target.value })}
                  aria-label={L("عدد الأيام", "Days")}
                />
              )}
            </fieldset>

            <label className="block">
              <span className="mb-1 block text-[14px] font-semibold text-foreground">{L("ملاحظة (اختياري)", "Note (optional)")}</span>
              <textarea
                className="focus-ring min-h-[88px] w-full rounded-md border-[1.5px] border-input bg-card p-3 text-[15px]"
                maxLength={2000}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </label>
            <p className="text-[13px] text-muted-foreground">
              {L("اكتب سعرك بدون أرقام هاتف. يتم التواصل من خلال مونترا بعد أن يختارك العميل.", "Do not write phone numbers — contact goes through Montra once the customer picks you.")}
            </p>

            {problem && <p role="alert" className="rounded-md bg-danger-soft p-3 text-[14px] text-danger">{problem}</p>}
            {quota && (
              <div role="alert" className="rounded-md bg-warning-soft p-3 text-[14px] text-foreground">
                <p>{quota}</p>
                <a href={appUrl} className="mt-2 inline-block font-semibold text-action-text underline">
                  {L("افتح التطبيق لترقية خطتك", "Open the app to upgrade")}
                </a>
              </div>
            )}

            <button type="submit" className={primary} disabled={busy}>
              {busy ? L("جاري الإرسال…", "Sending…") : editable && link.answered === "OFFER" ? L("حدّث العرض", "Update offer") : L("أرسل العرض", "Send offer")}
            </button>
          </form>

          {link.answered !== "OFFER" && (
            <div className="mt-4">
              {!declining ? (
                <button type="button" className={secondary} onClick={() => setDeclining(true)}>
                  {L("غير متوفر عندي", "Not available")}
                </button>
              ) : (
                <div className="space-y-3 rounded-md border border-border bg-card p-4">
                  <select className={field} value={reason} onChange={(e) => setReason(e.target.value as DeclineReason)} aria-label={L("السبب", "Reason")}>
                    {DECLINE_REASONS.map((x) => (
                      <option key={x} value={x}>{reasonLabel[x]}</option>
                    ))}
                  </select>
                  <button type="button" className={secondary} disabled={busy} onClick={() => void decline()}>
                    {L("تأكيد: غير متوفر", "Confirm: not available")}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <AppCta appUrl={appUrl} requestId={r.id} L={L} />
      <p className="mt-6 text-center text-[12px] text-text-faint">
        {L("مونترا — السوق المفتوح للمصاعد", "Montra — the open elevator market")}
      </p>
    </Shell>
  );
}

function AppCta({ appUrl, requestId, L }: { appUrl: string; requestId: string; L: (a: string, e: string) => string }) {
  return (
    <section className="mt-8 rounded-md border border-border bg-surface p-4 text-center">
      <p className="text-[15px] font-semibold text-foreground">{L("تريد متابعة كل طلباتك والرد بسرعة؟", "Want all your requests in one place?")}</p>
      <a href={appUrl} className={`${secondary} mt-3 flex items-center justify-center`}>
        {L("حمّل التطبيق وتابع كل طلباتك", "Get the app and see all your requests")}
      </a>
      {/* Already a Montra trader signed in on the web? The same request opens in the portal. */}
      <a href={`${TRADER_WEB}/dashboard/market/${requestId}`} className="mt-3 inline-block text-[14px] font-semibold text-action-text underline" rel="noopener">
        {L("لديّ حساب، افتح الطلب في حسابي", "I have an account — open this in my account")}
      </a>
    </section>
  );
}

function Dead({ code, status, onRetry, L }: { code: string; status: number; onRetry: () => void; L: (a: string, e: string) => string }) {
  const msg =
    code === "LINK_EXPIRED"
      ? [L("انتهت مدة الرابط", "This link has expired"), L("ستصلك الطلبات الجديدة على واتساب.", "New requests will reach you on WhatsApp.")]
      : code === "LINK_CLOSED"
        ? [L("أُغلق هذا الطلب", "This request is closed"), L("اكتفى العميل أو انتهت مدة الطلب. شكرًا لك.", "The customer is done or the request expired. Thank you.")]
        : status === 429
          ? [L("محاولات كثيرة", "Too many attempts"), L("انتظر دقيقة ثم حاول مرة أخرى.", "Wait a minute and try again.")]
          : status === 0
            ? [L("لا يوجد اتصال", "No connection"), L("تأكد من الإنترنت ثم حاول مرة أخرى.", "Check your internet and try again.")]
            : [L("الرابط غير صحيح", "This link is not valid"), L("تأكد من فتح الرابط كاملًا من رسالة مونترا.", "Open the full link from the Montra message.")];
  return (
    <div className="py-12 text-center">
      <h1 className="text-xl font-bold text-foreground">{msg[0]}</h1>
      <p className="mx-auto mt-2 max-w-sm text-[15px] text-muted-foreground">{msg[1]}</p>
      {(status === 0 || status === 429) && (
        <button type="button" className={`${secondary} mx-auto mt-6 max-w-xs`} onClick={onRetry}>
          {L("إعادة المحاولة", "Try again")}
        </button>
      )}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-xl bg-background px-4 pb-12 pt-5">
      <MontraLogo size="sm" className="mb-5" />
      {children}
    </div>
  );
}
