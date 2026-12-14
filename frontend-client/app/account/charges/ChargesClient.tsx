"use client";

/**
 * «فواتير مونترا» for everyone who pays the platform for a paid service and is not a supplier
 * in the trader portal: providers (monthly commission on in-app maintenance contracts) and used
 * sellers (featuring a listing). Wallet (EGP, instant) or bank transfer + receipt that an admin
 * confirms (backend/src/platform-charges, docs/MONEY.md §3). Only the invoice amount is shown:
 * no rates, no margin.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { usedHttp } from "@/lib/used/adapter";
import { usedApi } from "@/lib/used/api";
import type { Listing, Meta } from "@/lib/used/types";

interface Charge {
  id: string;
  kind: string;
  description: string;
  amount: number;
  currency: string;
  status: string;
  method: string | null;
  referenceCode: string;
  hasReceipt: boolean;
  rejectionReason: string | null;
  dueAt: string | null;
  overdue: boolean;
  createdAt: string;
  canCancel: boolean;
}
interface Charges {
  items: Charge[];
  open: Array<{ currency: string; count: number; total: number }>;
  methods: { wallet: boolean; walletCurrency: string };
  walletBalance: number;
  bankDetails: Record<string, unknown> | null;
}

const KIND: Record<string, [string, string]> = {
  USED_FEATURED: ["تمييز إعلان مستعمل", "Featured used listing"],
  CONTRACT_COMMISSION: ["عمولة عقد صيانة", "Maintenance contract commission"],
  JOB_COMMISSION: ["عمولة طلب فني فوري", "Instant technician job commission"],
};
const STATUS: Record<string, [string, string]> = {
  PENDING: ["بانتظار الدفع", "Waiting for payment"],
  RECEIPT_SUBMITTED: ["بانتظار تأكيد الإدارة", "Waiting for confirmation"],
  CONFIRMED: ["مؤكَّدة", "Confirmed"],
  CANCELLED: ["ملغاة", "Cancelled"],
  VOID: ["مُعفاة", "Waived"],
};

export function ChargesClient() {
  const { L, money } = useMarket();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [data, setData] = useState<Charges | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [mine, setMine] = useState<Listing[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=%2Faccount%2Fcharges");
  }, [sessionState, router]);

  const load = useCallback(() => {
    usedHttp
      .get<Charges>("/me/platform-charges")
      .then((r) => setData(r.data))
      .catch((err) => toast.error(apiError(err, L("تعذّر تحميل الفواتير", "Could not load the invoices"))));
  }, [L]);
  useEffect(() => {
    if (user) load();
  }, [user, load]);
  useEffect(() => {
    if (!user) return;
    usedApi
      .meta()
      .then(async (m) => {
        setMeta(m);
        if (m.featuredEnabled) setMine((await usedApi.mine({ status: "ACTIVE", limit: 50 })).items);
      })
      .catch(() => undefined);
  }, [user]);

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      load();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إتمام العملية", "Could not complete the action")));
    } finally {
      setBusy(null);
    }
  };
  const attach = (id: string, file: File | undefined) => {
    if (!file) return;
    void run(
      id,
      async () => {
        const { url } = await apiClient.uploadReceipt(file);
        await usedHttp.post(`/me/platform-charges/${id}/receipt`, { proofImageUrl: url });
      },
      L("وصل الإيصال. تؤكده الإدارة قريبًا.", "Receipt received. The team will confirm it shortly."),
    );
  };

  const bank = data?.bankDetails ? Object.entries(data.bankDetails).filter(([, v]) => !!v) : [];
  const date = (v: string) => new Date(v).toLocaleDateString("en-GB");

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <h1 className="text-2xl font-bold">{L("فواتير مونترا", "Montra invoices")}</h1>
      <p className="text-sm text-muted-foreground">
        {L(
          "فواتير الخدمات المدفوعة: عمولة عقود الصيانة وتمييز الإعلانات. ادفع من محفظتك أو بتحويل بنكي وارفع الإيصال.",
          "Invoices for paid services: maintenance-contract commission and featured listings. Pay from your wallet, or by bank transfer with a receipt.",
        )}
      </p>

      {!data ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="animate-spin" />{L("جارٍ التحميل", "Loading")}</p>
      ) : (
        <>
          <section className="rounded-lg bg-card p-4 shadow-1">
            <p className="text-sm text-muted-foreground">{L("مستحق عليك", "You owe")}</p>
            <p className="text-2xl font-bold">{data.open.length ? data.open.map((o) => money(o.total, o.currency)).join(" + ") : L("لا شيء", "Nothing")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{L(`رصيد محفظتك: ${money(data.walletBalance, data.methods.walletCurrency)}`, `Your wallet: ${money(data.walletBalance, data.methods.walletCurrency)}`)}</p>
          </section>

          {meta?.featuredEnabled && (
            <section className="space-y-3 rounded-lg bg-card p-4 shadow-1">
              <h2 className="font-semibold">{L("ميّز إعلاناتك", "Feature your listings")}</h2>
              <p className="text-xs text-muted-foreground">
                {L(`الإعلان المميز يظهر بشارة «مميز» أعلى النتائج لمدة ${meta.featuredDays ?? ""} يوم بسعر ${meta.featuredPrice ? money(meta.featuredPrice, "EGP") : ""}.`, `A featured listing shows a «Featured» badge above the results for ${meta.featuredDays ?? ""} days at ${meta.featuredPrice ? money(meta.featuredPrice, "EGP") : ""}.`)}
              </p>
              {mine.length === 0 ? (
                <p className="text-sm text-muted-foreground">{L("لا توجد إعلانات منشورة.", "No live listings.")} <Link className="text-primary underline" href="/used/mine">{L("إعلاناتي", "My listings")}</Link></p>
              ) : (
                mine.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{l.title}</span>
                    <Button size="sm" variant="outline" disabled={busy === l.id} onClick={() => void run(l.id, () => usedHttp.post("/me/platform-charges/used-featured", { listingId: l.id }), L("تم إنشاء الفاتورة. ادفعها من الأسفل.", "Invoice created. Pay it below."))}>
                      {L("اطلب التمييز", "Request featuring")}
                    </Button>
                  </div>
                ))
              )}
            </section>
          )}

          {data.items.length === 0 && <p className="text-sm text-muted-foreground">{L("لا توجد فواتير بعد.", "No invoices yet.")}</p>}
          {data.items.map((c) => {
            const open = c.status === "PENDING" || c.status === "RECEIPT_SUBMITTED";
            return (
              <section key={c.id} className="flex flex-col gap-2 rounded-lg bg-card p-4 shadow-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{L(...(KIND[c.kind] ?? [c.kind, c.kind]))} · {money(c.amount, c.currency)}</p>
                  <Badge variant={c.status === "CONFIRMED" ? "success" : "secondary"}>{L(...(STATUS[c.status] ?? [c.status, c.status]))}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{c.description}</p>
                <p className="text-xs text-muted-foreground">
                  <bdi dir="ltr">{c.referenceCode}</bdi> · {date(c.createdAt)}
                  {c.dueAt && open ? ` · ${c.overdue ? L("متأخرة", "Overdue") : L("الاستحقاق", "Due")} ${date(c.dueAt)}` : ""}
                </p>
                {c.rejectionReason && c.status === "PENDING" && <p className="text-xs text-destructive">{L(`رُفض الإيصال: ${c.rejectionReason}`, `Receipt rejected: ${c.rejectionReason}`)}</p>}
                {open && (
                  <div className="space-y-2 rounded-md bg-muted p-3 text-sm">
                    {c.status === "PENDING" && bank.length > 0 && (
                      <>
                        <p>{L("حوّل المبلغ إلى الحساب التالي ثم ارفع صورة الإيصال:", "Transfer the amount to this account, then upload the receipt:")}</p>
                        {bank.map(([k, v]) => (<p key={k} dir="auto" className="font-mono">{String(v)}</p>))}
                        <p className="text-xs text-muted-foreground">{L(`اكتب هذا المرجع في التحويل: ${c.referenceCode}`, `Write this reference on the transfer: ${c.referenceCode}`)}</p>
                      </>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      {c.status === "PENDING" && c.currency === data.methods.walletCurrency && (
                        <Button size="sm" variant="electric" disabled={busy === c.id} onClick={() => void run(c.id, () => usedHttp.post(`/me/platform-charges/${c.id}/pay-wallet`), L("تم الدفع من المحفظة", "Paid from the wallet"))}>
                          {L("ادفع من المحفظة", "Pay from wallet")}
                        </Button>
                      )}
                      <label className="cursor-pointer text-sm text-primary underline">
                        {c.hasReceipt ? L("استبدال الإيصال", "Replace receipt") : L("رفع إيصال التحويل", "Upload transfer receipt")}
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; attach(c.id, f); }} />
                      </label>
                      {c.canCancel && (
                        <Button size="sm" variant="ghost" disabled={busy === c.id} onClick={() => void run(c.id, () => usedHttp.post(`/me/platform-charges/${c.id}/cancel`))}>
                          {L("إلغاء الطلب", "Cancel request")}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
