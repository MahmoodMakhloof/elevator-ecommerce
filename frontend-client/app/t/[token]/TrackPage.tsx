"use client";

/**
 * /t/<token> — the customer follows ONE request from the signed link Montra sent on WhatsApp:
 * no account, no password. Same privacy as the signed-in view: traders' contacts stay hidden
 * until the explicit «اعرض رقم التاجر» tap. «افتح في حسابي» goes to phone sign-in, where the
 * first OTP with this number takes over the account the team opened for the customer.
 */
import { useCallback, useEffect, useState } from "react";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { useMarket } from "@/components/market/shared";
import { arCount } from "@/lib/i18n/v2-count";
import { TrackError, claimHref, fetchTrack, revealTrackContact, type TrackContact, type TrackOffer, type TrackView } from "@/lib/market/request-track";

const primary = "press focus-ring flex h-[52px] w-full items-center justify-center rounded bg-action px-5 text-base font-bold text-action-foreground hover:bg-action-hover disabled:opacity-50";
const secondary = "press focus-ring flex h-12 w-full items-center justify-center rounded border-[1.5px] border-border-strong bg-card px-4 text-[15px] font-semibold text-foreground hover:bg-surface disabled:opacity-50";

type Screen = { kind: "loading" } | { kind: "error"; status: number } | { kind: "ready"; view: TrackView };

export function TrackPage({ token }: { token: string }) {
  const { L, money } = useMarket();
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const [contacts, setContacts] = useState<Record<string, TrackContact>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setScreen({ kind: "ready", view: await fetchTrack(token) });
    } catch (e) {
      setScreen({ kind: "error", status: e instanceof TrackError ? e.status : 0 });
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const reveal = async (offerId: string) => {
    setBusy(offerId);
    setProblem(null);
    try {
      const c = await revealTrackContact(token, offerId);
      setContacts((m) => ({ ...m, [offerId]: c }));
    } catch (e) {
      setProblem(e instanceof TrackError && e.status === 429 ? L("حاول بعد دقيقة.", "Try again in a minute.") : L("حدثت مشكلة. حاول مرة أخرى.", "Something went wrong. Try again."));
    } finally {
      setBusy(null);
    }
  };

  if (screen.kind === "loading") return <Shell><p className="py-16 text-center text-muted-foreground">{L("جاري التحميل…", "Loading…")}</p></Shell>;
  if (screen.kind === "error") {
    const gone = screen.status === 410;
    return (
      <Shell>
        <h1 className="mt-6 text-xl font-extrabold text-foreground">
          {gone ? L("انتهت صلاحية هذا الرابط", "This link has expired") : screen.status === 0 ? L("لا يوجد اتصال", "No connection") : L("الرابط غير صحيح", "This link is not valid")}
        </h1>
        <p className="mt-2 text-[15px] text-muted-foreground">
          {gone
            ? L("افتح تطبيق مونترا وادخل برقمك نفسه لترى طلبك، أو راسلنا على واتساب.", "Open the Montra app and sign in with your number to see your request, or message us on WhatsApp.")
            : screen.status === 0
              ? L("تأكد من الإنترنت ثم حاول مرة أخرى.", "Check your internet and try again.")
              : L("اطلب من فريق مونترا إرسال الرابط مرة أخرى.", "Ask the Montra team to send you the link again.")}
        </p>
        {screen.status === 0 && <button type="button" onClick={() => void load()} className={`${secondary} mt-4`}>{L("إعادة المحاولة", "Retry")}</button>}
      </Shell>
    );
  }

  const { request: r, link } = screen.view;
  const currency = r.country?.currency ?? "";
  const decimals = r.country?.currencyDecimals ?? 2;
  const offers = r.offers ?? [];
  const priceOf = (o: TrackOffer) => Number(o.total ?? o.minPrice ?? 0);

  return (
    <Shell>
      <h1 className="text-xl font-extrabold text-foreground">{r.title}</h1>
      {r.reference && <p className="mt-1 text-[13px] text-muted-foreground">{L("رقم الطلب", "Reference")}: {r.reference}</p>}
      {r.description && <p className="mt-3 whitespace-pre-line text-[15px] text-foreground">{r.description}</p>}
      {!!r.images?.length && (
        <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
          {r.images.slice(0, 8).map((src) => (
            <a key={src} href={src} target="_blank" rel="noopener noreferrer" className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" width={96} height={96} className="h-24 w-24 rounded-md border border-border object-cover" />
            </a>
          ))}
        </div>
      )}

      <h2 className="mt-6 text-base font-bold text-foreground">
        {offers.length ? L(`عروض التجار (${offers.length})`, `Trader offers (${offers.length})`) : L("لا توجد عروض بعد", "No offers yet")}
      </h2>
      {!offers.length && <p className="mt-1 text-[14px] text-muted-foreground">{L("نبلّغ التجار المناسبين الآن، وسنراسلك على واتساب فور وصول أول عرض.", "We are notifying matching traders. We will WhatsApp you when an offer arrives.")}</p>}

      <ul className="mt-3 space-y-3">
        {offers.map((o) => {
          const c = contacts[o.id] ?? (o.contacted ? o.contact : null);
          return (
            <li key={o.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] font-bold text-foreground">{o.trader.companyName}</span>
                <span className="text-[17px] font-extrabold text-foreground">{money(priceOf(o), currency, decimals)}</span>
              </div>
              {o.deliveryDays != null && (
                <p className="mt-1 text-[13px] text-muted-foreground">{o.deliveryDays > 0 ? L(`التوريد خلال ${arCount(o.deliveryDays, ["يوم واحد", "يومين", "أيام", "يومًا", "يوم"])}`, `Ready in ${o.deliveryDays} ${o.deliveryDays === 1 ? "day" : "days"}`) : L("متوفر الآن", "Available now")}</p>
              )}
              {o.note && <p className="mt-2 text-[14px] text-foreground">{o.note}</p>}
              {c ? (
                <div className="mt-3 flex gap-2">
                  {c.phone && <a href={`tel:${c.phone}`} className={secondary}>{L("اتصل", "Call")} {c.phone}</a>}
                  {c.whatsappUrl && <a href={c.whatsappUrl} target="_blank" rel="noopener noreferrer" className={secondary}>{L("واتساب", "WhatsApp")}</a>}
                </div>
              ) : (
                <button type="button" disabled={busy === o.id} onClick={() => void reveal(o.id)} className={`${secondary} mt-3`}>
                  {L("اعرض رقم التاجر", "Show the trader's number")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {problem && <p role="alert" className="mt-3 text-[14px] font-semibold text-destructive">{problem}</p>}

      {link.claimable && (
        <section className="mt-8 rounded-md border border-border bg-surface p-4 text-center">
          <p className="text-[15px] font-semibold text-foreground">{L("تريد متابعة طلباتك والطلب مرة أخرى بسهولة؟", "Want to track your requests and reorder easily?")}</p>
          <a href={claimHref(r.id)} className={`${primary} mt-3`}>{L("افتح في حسابي (برقمك)", "Open in my account (with your number)")}</a>
          <p className="mt-2 text-[12px] text-muted-foreground">{L("سنرسل لك رمزًا على واتساب. لا حاجة إلى كلمة مرور.", "We send a code on WhatsApp. No password.")}</p>
        </section>
      )}
      <p className="mt-8 text-center text-[12px] text-muted-foreground">{L("مونترا — السوق المفتوح للمصاعد", "Montra — the open elevator market")}</p>
    </Shell>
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
