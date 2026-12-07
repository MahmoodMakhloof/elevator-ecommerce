"use client";

/**
 * A supply tender for a parts trader: teaser → pay the entry fee (wallet or
 * bank transfer + receipt) → full file (private files) → sealed bid (edit or
 * withdraw until the deadline) → outcome (won: customer contact). Same flow as
 * frontend-client /provider/tenders/[id] and the business app tenders/[id].
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Loader2, Lock, MessageCircle, Phone } from "lucide-react";
import { toast } from "react-hot-toast";
import { RoleGate } from "@/components/RoleGate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { tendersApi } from "@/lib/tenders/api";
import type { BidderTender, TenderFile, TenderService } from "@/lib/tenders/types";
import { FollowUpBox, TeaserTrust } from "@/components/tenders/trust";
import { AttachmentsInput, FeePanel, FileList, ServiceChips, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/kit";
import { OutcomeBanner, SealedBid } from "@/components/tenders/BidMotion";
import { LoadingState } from "@/components/portal/loading-state";

interface BidForm {
  totalAmount: string;
  breakdown: Partial<Record<TenderService, string>>;
  executionDays: string;
  warranty: string;
  paymentTerms: string;
  notes: string;
  files: TenderFile[];
}

const emptyForm: BidForm = { totalAmount: "", breakdown: {}, executionDays: "", warranty: "", paymentTerms: "", notes: "", files: [] };

function TraderTender() {
  const { L, money, name, date, left, serviceLabel } = useTenders();
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<BidderTender | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<BidForm>(emptyForm);
  const [busy, setBusy] = useState(false);
  // v7 motion (visual only): the envelope seals with motion right after a submit.
  const [justSealed, setJustSealed] = useState(false);

  const fill = useCallback((v: BidderTender) => {
    setD(v);
    if (v.joined && v.myBid) {
      const b = v.myBid;
      setForm({
        totalAmount: String(b.totalAmount),
        breakdown: Object.fromEntries(b.breakdown.map((x) => [x.service, String(x.amount)])),
        executionDays: b.executionDays != null ? String(b.executionDays) : "",
        warranty: b.warranty ?? "",
        paymentTerms: b.paymentTerms ?? "",
        notes: b.notes ?? "",
        files: b.files,
      });
    }
  }, []);

  const load = useCallback(async () => {
    try {
      fill(await tendersApi.get(id));
    } catch (err) {
      setError(apiError(err, L("تعذّر تحميل المناقصة", "Could not load the tender")));
    }
  }, [id, L, fill]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <p className="mx-auto max-w-3xl text-destructive">{error}</p>;
  if (!d) return <LoadingState variant="detail" />;
  const t = d.teaser;
  const cur = (n: number) => money(n, t.currency, t.currencyDecimals);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(form.totalAmount);
    if (!(total > 0)) {
      toast.error(L("اكتب السعر الإجمالي", "Enter the total price"));
      return;
    }
    setBusy(true);
    try {
      const breakdown = t.services
        .filter((s) => form.breakdown[s] && Number(form.breakdown[s]) >= 0)
        .map((s) => ({ service: s, amount: Number(form.breakdown[s]) }));
      fill(
        await tendersApi.bid(id, {
          totalAmount: total,
          breakdown,
          executionDays: form.executionDays ? Number(form.executionDays) : undefined,
          warranty: form.warranty.trim() || undefined,
          paymentTerms: form.paymentTerms.trim() || undefined,
          notes: form.notes.trim() || undefined,
          attachments: form.files,
        }),
      );
      setJustSealed(true);
      toast.success(L("حُفظ عرضك (مغلق حتى الموعد النهائي)", "Bid saved (sealed until the deadline)"));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ العرض", "Could not save the bid")));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    if (!window.confirm(L("سحب عرضك؟ يمكنك تقديمه من جديد قبل الموعد النهائي.", "Withdraw your bid? You can bid again before the deadline."))) return;
    setBusy(true);
    try {
      fill(await tendersApi.withdraw(id));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر سحب العرض", "Could not withdraw")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Link href="/dashboard/tenders" className="text-sm text-muted-foreground hover:underline">{L("← المناقصات", "← Tenders")}</Link>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <TenderStatusBadge status={t.status} />
        </div>
        <ServiceChips services={t.services} />
        <p className="text-sm text-muted-foreground">
          {t.reference} · {[name(t.region ?? null), t.countryCode].filter(Boolean).join("، ")} · {L("نُشرت", "Published")} {date(t.createdAt)} ·{" "}
          {L("آخر موعد", "Deadline")}: {date(t.deadline)} {t.status === "OPEN" && `(${left(t.deadline)})`}
        </p>
        <TeaserTrust scale={t.scale} companiesJoined={t.companiesJoined} customer={t.customer} currency={t.currency} />
      </div>

      {!d.joined && (
        <>
          <Card className="p-4 text-sm">
            {L(`تحتوي المناقصة على ${t.linesCount} بند و${t.filesCount} ملف. ادفع رسوم الدخول لرؤية الوصف الكامل والملفات وتقديم عرضك.`,
              `This tender has ${t.linesCount} lines and ${t.filesCount} files. Pay the entry fee to see the full description and files and to bid.`)}
          </Card>
          {d.canJoin ? (
            <FeePanel
              title={L("رسوم دخول المناقصة", "Tender entry fee")}
              amount={t.entryFee}
              currency={t.currency}
              decimals={t.currencyDecimals}
              pending={d.pendingPayment}
              onPay={async (m) => {
                const r = await tendersApi.join(id, m);
                if (r.joined) {
                  fill(r.detail);
                  toast.success(L("انضممت إلى المناقصة", "You joined the tender"));
                }
                return r;
              }}
              onChanged={() => void load()}
            />
          ) : d.pendingPayment?.status === "RECEIPT_SUBMITTED" ? (
            <Card className="p-4 text-sm">{L("إيصالك قيد المراجعة.", "Your receipt is under review.")}</Card>
          ) : !d.eligible ? (
            <Card className="p-4 text-sm">{L("هذه المناقصة لا تطلب توريد قطع، فهي متاحة للشركات الموثّقة فقط.", "This tender does not ask for parts supply: it is open to verified companies only.")}</Card>
          ) : null}
        </>
      )}

      {d.joined && (
        <>
          {d.outcome === "WON" && <OutcomeBanner outcome="WON" L={L} />}
          {d.outcome === "WON" && d.customerContact && (
            <Card className="space-y-2 border-electric p-4">
              <h2 className="font-semibold">{L("رست عليك المناقصة — تواصل مع العميل", "You won — contact the customer")}</h2>
              <p>{d.customerContact.name}</p>
              <div className="flex flex-wrap gap-2">
                {d.customerContact.phone && (<Button asChild size="sm" variant="outline"><a href={`tel:${d.customerContact.phone}`} dir="ltr"><Phone className="size-4" />{d.customerContact.phone}</a></Button>)}
                {d.customerContact.whatsappUrl && (<Button asChild size="sm" variant="outline"><a href={d.customerContact.whatsappUrl} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4" />WhatsApp</a></Button>)}
              </div>
            </Card>
          )}
          {d.outcome === "WON" && d.followUp && (
            <FollowUpBox
              mine={d.followUp.mine}
              other={d.followUp.customer}
              submit={async (st) => setD(await tendersApi.progress(t.id, st))}
              rate={{ allowed: !!d.canRateCustomer, done: d.myCustomerReview ?? null, submit: async (r, c) => setD(await tendersApi.rateCustomer(t.id, r, c)) }}
            />
          )}
          {d.outcome === "LOST" && <OutcomeBanner outcome="LOST" L={L} />}
          {d.outcome === "CANCELLED" && <Card className="p-4 text-sm">{L("أُلغيت المناقصة.", "The tender was cancelled.")}{d.participantStatus === "REFUNDED" && L(" أُعيدت رسوم الدخول إلى محفظتك.", " Your entry fee went back to your wallet.")}</Card>}

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{L("ملف المناقصة", "Tender file")}</h2>
            {d.tender.description && <p className="whitespace-pre-line text-sm">{d.tender.description}</p>}
            {d.tender.siteVisitNote && <p className="text-sm"><strong>{L("معاينة الموقع: ", "Site visit: ")}</strong>{d.tender.siteVisitNote}</p>}
            <FileList files={d.tender.files} />
            {d.tender.items.length > 0 && (
              <table className="w-full text-sm">
                <tbody>
                  {d.tender.items.map((it) => (
                    <tr key={it.id} className="border-b">
                      <td className="p-1">{it.name}{it.specs && <span className="block text-xs text-muted-foreground">{it.specs}</span>}</td>
                      <td className="p-1 text-end" dir="ltr">{it.quantity} {it.unit ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          {/* The submitted bid, sealed: real submitted time + live countdown to the opening. */}
          {d.myBid?.status === "SUBMITTED" && !d.outcome && t.status === "OPEN" && (
            <SealedBid key={d.myBid.updatedAt} submittedAt={d.myBid.updatedAt ?? d.myBid.submittedAt} deadline={t.deadline} justSealed={justSealed} L={L} time={(iso) => date(iso) ?? ""} />
          )}

          {d.canBid ? (
            <form onSubmit={submit}>
              <Card className="space-y-4 p-4">
                <h2 className="flex items-center gap-2 font-semibold"><Lock className="size-4" />{d.myBid?.status === "SUBMITTED" ? L("عرضك (يمكنك تعديله)", "Your bid (editable)") : L("قدّم عرضك", "Place your bid")}</h2>
                <div className="space-y-1">
                  <Label htmlFor="b-total">{L(`السعر الإجمالي (${t.currency})`, `Total price (${t.currency})`)}</Label>
                  <Input id="b-total" type="number" min={0.001} step="any" required value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} />
                </div>
                {t.services.length > 1 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {t.services.map((s) => (
                      <div key={s} className="space-y-1">
                        <Label htmlFor={`b-${s}`}>{serviceLabel(s)} {L("(اختياري)", "(optional)")}</Label>
                        <Input id={`b-${s}`} type="number" min={0} step="any" value={form.breakdown[s] ?? ""} onChange={(e) => setForm({ ...form, breakdown: { ...form.breakdown, [s]: e.target.value } })} />
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="b-days">{L("مدة التنفيذ / التوريد (أيام)", "Execution / delivery (days)")}</Label>
                    <Input id="b-days" type="number" min={0} max={3650} value={form.executionDays} onChange={(e) => setForm({ ...form, executionDays: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="b-warranty">{L("الضمان", "Warranty")}</Label>
                    <Input id="b-warranty" maxLength={200} value={form.warranty} onChange={(e) => setForm({ ...form, warranty: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="b-terms">{L("شروط الدفع", "Payment terms")}</Label>
                  <Textarea id="b-terms" rows={2} maxLength={2000} value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="b-notes">{L("ملاحظات", "Notes")}</Label>
                  <Textarea id="b-notes" rows={3} maxLength={4000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>{L("مرفقات العرض (مثل جدول الكميات مسعّرًا)", "Bid attachments (e.g. the priced bill of quantities)")}</Label>
                  <AttachmentsInput value={form.files} onChange={(files) => setForm({ ...form, files })} max={10} />
                </div>
                <p className="text-xs text-muted-foreground">{L("لا يرى العميل ولا المشاركون الآخرون سعرك قبل الموعد النهائي.", "Neither the customer nor other bidders see your price before the deadline.")}</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="electric" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}{L("حفظ العرض", "Save bid")}</Button>
                  {d.myBid?.status === "SUBMITTED" && (<Button type="button" variant="ghost" className="text-destructive" disabled={busy} onClick={() => void withdraw()}>{L("سحب العرض", "Withdraw")}</Button>)}
                </div>
              </Card>
            </form>
          ) : (
            d.myBid && (
              <Card className="space-y-1 p-4 text-sm">
                <h2 className="font-semibold">{L("عرضك", "Your bid")}</h2>
                {d.myBid.status === "WITHDRAWN" ? <p>{L("سحبت عرضك.", "You withdrew your bid.")}</p> : (
                  <>
                    <p>{L("الإجمالي: ", "Total: ")}{cur(d.myBid.totalAmount)}</p>
                    {d.myBid.executionDays != null && <p>{L("المدة: ", "Time: ")}{d.myBid.executionDays} {L("يوم", "days")}</p>}
                    <FileList files={d.myBid.files} />
                  </>
                )}
              </Card>
            )
          )}
        </>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <RoleGate allow={["TRADER"]}>
      <TraderTender />
    </RoleGate>
  );
}
