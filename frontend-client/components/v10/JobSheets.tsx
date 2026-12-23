"use client";

/**
 * «اطلب فني» job (buyer journey, v10):
 *  - «وجدت فنيًا» → «مع من اتفقت؟» (a provider who sent an offer | من خارج مونترا |
 *    no answer) + optional price → POST /service-jobs/:id/close { deal? }
 *  - «إلغاء الطلب» with an optional reason → POST /service-jobs/:id/cancel
 *  - maintenance contract terms on an offer and «اقبل العقد» (building address,
 *    elevators, start date) → POST /service-jobs/offers/:offerId/accept-contract
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Price } from "@/components/v2/Price";
import { Sheet } from "@/components/v2/Sheet";
import { parseAmount, useV10 } from "@/lib/i18n/v10";
import { cn } from "@/lib/utils";
import { servicesApi, type JobDetail, type JobOffer, type JobStatus } from "@/app/technicians/_lib/api";

const errorText = (err: unknown, fallback: string) => {
  const m = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof m === "string" && m ? m : Array.isArray(m) && typeof m[0] === "string" ? m[0] : fallback;
};

const radioCls = (on: boolean) =>
  cn(
    "focus-ring press flex min-h-[54px] w-full items-center gap-3 rounded-lg bg-card px-4 text-start text-[15px] font-semibold",
    on ? "border-2 border-action bg-action-soft" : "border border-border",
  );

function Dot({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("grid size-[22px] shrink-0 place-items-center rounded-full border-2", on ? "border-action" : "border-radio-ring")}>
      <span className={cn("size-2 rounded-full", on ? "bg-action" : "bg-transparent")} />
    </span>
  );
}

const fieldCls = "h-12 w-full rounded-md border-[1.5px] border-input bg-card px-3 text-[15px] font-normal outline-none focus:border-action focus:shadow-focus";

/** «وجدت فنيًا» + «إلغاء الطلب» with their sheets. */
export function JobCloseActions({ job, onChanged }: { job: JobDetail; onChanged: (status: JobStatus) => void }) {
  const c = useV10();
  const [sheet, setSheet] = useState<"close" | "cancel" | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!job.canClose) return null;

  // One choice per provider who sent an offer.
  const providers = Array.from(new Map(job.offers.map((o) => [o.provider.id, o.provider.displayName])).entries());
  const n = parseAmount(price);
  const priceBad = price.trim() !== "" && !(Number.isFinite(n) && n > 0);
  const answering = !!who && who !== "none";

  const run = async (kind: "close" | "cancel") => {
    if (kind === "close" && answering && priceBad) return;
    setBusy(true);
    try {
      const body =
        kind === "cancel"
          ? { reason: reason.trim() || undefined }
          : answering
            ? { deal: { ...(who === "outside" ? { outside: true } : { providerId: who as string }), ...(price.trim() ? { price: n } : {}) } }
            : {};
      const r = await servicesApi.closeJob(job.id, kind, body);
      toast.success(kind === "cancel" ? c.job.cancelled : c.job.closed);
      setSheet(null);
      onChanged(r.status);
    } catch (err) {
      toast.error(errorText(err, c.common.failed));
    } finally {
      setBusy(false);
    }
  };

  const open = (k: "close" | "cancel") => {
    // «مع مَن اتفقت؟» on the job page asks the same: an answer given there is already chosen here.
    setWho(job.deal?.answer === "HIRED" ? job.deal.providerId : job.deal?.answer === "HIRED_ELSEWHERE" ? "outside" : null);
    setPrice(job.deal?.price ? String(job.deal.price) : "");
    setReason("");
    setSheet(k);
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        data-testid="job-found"
        onClick={() => open("close")}
        className="focus-ring press flex h-12 items-center justify-center rounded-md border-[1.5px] border-border-strong bg-card px-5 text-[15px] font-semibold"
      >
        {c.job.found}
      </button>
      <button type="button" onClick={() => open("cancel")} className="focus-ring flex min-h-11 items-center justify-center rounded-md text-sm font-semibold text-destructive">
        {c.job.cancel}
      </button>

      <Sheet
        open={sheet === "close"}
        onOpenChange={(v) => !busy && setSheet(v ? "close" : null)}
        title={c.job.closeTitle}
        description={c.job.closeBody}
        closeLabel={c.common.close}
        footer={
          <button
            type="button"
            onClick={() => void run("close")}
            disabled={busy || (answering && priceBad)}
            aria-busy={busy}
            className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60"
          >
            {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
            {c.job.closeConfirm}
          </button>
        }
      >
        <div className="flex flex-col gap-4">
          <div role="radiogroup" aria-label={c.job.closeTitle} className="flex flex-col gap-2">
            {[...providers.map(([id, name]) => ({ key: id, label: name })), { key: "outside", label: c.job.outside }, { key: "none", label: c.job.noAnswer }].map((x) => (
              <button key={x.key} type="button" role="radio" aria-checked={who === x.key} onClick={() => setWho(x.key)} className={radioCls(who === x.key)}>
                <Dot on={who === x.key} />
                <span className="min-w-0 truncate">{x.label}</span>
              </button>
            ))}
          </div>
          {answering && (
            <label className="v2-fade flex flex-col gap-2 text-[13px] font-semibold">
              <span>
                {c.job.price} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
              </span>
              <span className="flex h-12 items-center gap-2 rounded-md border-[1.5px] border-input bg-card px-3 focus-within:border-action focus-within:shadow-focus">
                <input
                  inputMode="decimal"
                  dir="ltr"
                  maxLength={14}
                  value={price}
                  aria-invalid={priceBad || undefined}
                  onChange={(e) => setPrice(e.target.value)}
                  className="h-full min-w-0 flex-1 bg-transparent text-[17px] font-bold outline-none tabular"
                />
                <span className="text-xs font-medium text-muted-foreground">{job.country.currency}</span>
              </span>
            </label>
          )}
        </div>
      </Sheet>

      <Sheet
        open={sheet === "cancel"}
        onOpenChange={(v) => !busy && setSheet(v ? "cancel" : null)}
        title={c.job.cancelTitle}
        description={c.job.cancelBody}
        closeLabel={c.common.close}
        footer={
          <button
            type="button"
            onClick={() => void run("cancel")}
            disabled={busy}
            aria-busy={busy}
            className="focus-ring press flex h-12 w-full items-center justify-center gap-2 rounded-md bg-destructive text-[15px] font-semibold text-destructive-foreground disabled:opacity-60"
          >
            {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
            {c.job.cancelConfirm}
          </button>
        }
      >
        <label className="flex flex-col gap-2 text-[13px] font-semibold">
          <span>
            {c.job.cancelReason} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
          </span>
          <textarea
            value={reason}
            maxLength={500}
            rows={3}
            onChange={(e) => setReason(e.target.value)}
            placeholder={c.job.cancelPlaceholder}
            className="w-full rounded-md border-[1.5px] border-input bg-card px-3 py-2 text-[15px] font-normal outline-none focus:border-action focus:shadow-focus"
          />
        </label>
      </Sheet>
    </div>
  );
}

/** The contract terms of a maintenance offer (nothing when it has none). */
export function OfferContractTerms({ offer, decimals }: { offer: JobOffer; decimals: number }) {
  const c = useV10();
  if (offer.monthlyPrice == null || offer.visitsPerMonth == null || offer.months == null) return null;
  return (
    <section data-testid="offer-contract" className="flex flex-col gap-2 rounded-md bg-action-soft/60 p-3">
      <h3 className="m-0 text-sm font-bold">{c.job.contractTitle}</h3>
      <dl className="m-0 grid grid-cols-3 gap-2 text-center text-[13px]">
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">{c.job.monthly}</dt>
          <dd className="m-0 font-semibold">
            <Price amount={offer.monthlyPrice} currency={offer.currency} decimals={decimals} size="sm" />
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">{c.job.visits}</dt>
          <dd className="m-0 font-semibold">{c.job.visitsN(offer.visitsPerMonth)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">{c.job.months}</dt>
          <dd className="m-0 font-semibold">{c.job.monthsN(offer.months)}</dd>
        </div>
      </dl>
    </section>
  );
}

/** «اقبل العقد»: a secondary button and its form; opens the new contract on success. */
export function AcceptContract({ offer }: { offer: JobOffer }) {
  const c = useV10();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [elevators, setElevators] = useState("1");
  const [start, setStart] = useState("");
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  if (!offer.contractOffer) return null;
  const addressBad = address.trim().length < 3;
  const count = Math.round(parseAmount(elevators));
  const countBad = !(Number.isFinite(count) && count >= 1 && count <= 200);

  const send = async () => {
    setTouched(true);
    if (addressBad || countBad) return;
    setBusy(true);
    try {
      const contract = await servicesApi.acceptContract(offer.id, {
        buildingAddress: address.trim(),
        elevatorsCount: count,
        ...(start ? { startDate: start } : {}),
      });
      toast.success(c.job.accepted);
      setOpen(false);
      router.push(`/technicians/contracts/${encodeURIComponent(contract.id)}`);
    } catch (err) {
      toast.error(errorText(err, c.common.failed));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="accept-contract"
        onClick={() => setOpen(true)}
        className="focus-ring press flex h-12 w-full items-center justify-center rounded-md border-[1.5px] border-action bg-card px-5 text-[15px] font-semibold text-action-text"
      >
        {c.job.accept}
      </button>
      <Sheet
        open={open}
        onOpenChange={(v) => !busy && setOpen(v)}
        title={c.job.acceptTitle}
        description={c.job.acceptBody}
        closeLabel={c.common.close}
        footer={
          <button
            type="button"
            onClick={() => void send()}
            disabled={busy}
            aria-busy={busy}
            className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60"
          >
            {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
            {c.job.acceptConfirm}
          </button>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-[13px] font-semibold">
            {c.job.address}
            <input
              value={address}
              maxLength={300}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={c.job.addressPlaceholder}
              aria-invalid={(touched && addressBad) || undefined}
              className={fieldCls}
            />
            {touched && addressBad ? <span className="font-normal text-destructive">{c.job.addressShort}</span> : null}
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-[13px] font-semibold">
              {c.job.elevators}
              <input
                inputMode="numeric"
                dir="ltr"
                maxLength={3}
                value={elevators}
                aria-invalid={(touched && countBad) || undefined}
                onChange={(e) => setElevators(e.target.value)}
                className={cn(fieldCls, "tabular")}
              />
            </label>
            <label className="flex flex-col gap-2 text-[13px] font-semibold">
              <span>
                {c.job.startDate} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
              </span>
              <input type="date" dir="ltr" value={start} onChange={(e) => setStart(e.target.value)} className={cn(fieldCls, "tabular")} />
              <span className="font-normal text-muted-foreground">{c.job.startHint}</span>
            </label>
          </div>
        </div>
      </Sheet>
    </>
  );
}
