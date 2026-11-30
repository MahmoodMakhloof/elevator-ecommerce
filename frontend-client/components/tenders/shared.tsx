"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Paperclip, Upload, Wallet, Landmark, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiError, useMarket } from "@/components/market/shared";
import { apiClient } from "@/lib/api/client";
import { tendersApi } from "@/lib/tenders/api";
import type { BankDetails, PayMethod, TenderFile, TenderPayment, TenderService, TenderStatus } from "@/lib/tenders/types";

export { apiError };

/** Copy helpers for tenders, on top of the market ones (L, money, name, ago). */
export function useTenders() {
  const m = useMarket();
  const { L, ar } = m;
  const serviceLabel = (s: TenderService) =>
    ({
      INSTALLATION: L("تركيب", "Installation"),
      MAINTENANCE: L("صيانة", "Maintenance"),
      SUPPLY: L("توريد", "Supply"),
      MODERNIZATION: L("تحديث", "Modernization"),
      REPAIR: L("إصلاح", "Repair"),
      OTHER: L("أخرى", "Other"),
    })[s] ?? s;
  const date = (iso: string | null | undefined) =>
    iso ? new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "—";
  const left = (iso: string) => {
    const ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return L("انتهى الموعد", "Deadline passed");
    const h = Math.floor(ms / 3_600_000);
    if (h < 48) return L(`متبقٍ ${h} ساعة`, `${h} h left`);
    return L(`متبقٍ ${Math.floor(h / 24)} يوم`, `${Math.floor(h / 24)} days left`);
  };
  return { ...m, serviceLabel, date, left };
}

export function TenderStatusBadge({ status }: { status: TenderStatus }) {
  const { L } = useMarket();
  const map: Record<TenderStatus, [string, string, "success" | "secondary" | "warning" | "outline" | "info" | "electric"]> = {
    DRAFT: ["مسودة", "Draft", "secondary"],
    PENDING_PAYMENT: ["بانتظار الدفع", "Awaiting payment", "warning"],
    OPEN: ["تستقبل العروض", "Receiving bids", "success"],
    CLOSED: ["مغلقة — العروض ظاهرة", "Closed — bids open", "info"],
    AWARDED: ["تمت الترسية", "Awarded", "electric"],
    CANCELLED: ["ملغاة", "Cancelled", "outline"],
    EXPIRED_NO_BIDS: ["انتهت دون عروض", "Ended without bids", "outline"],
  };
  const [ar, en, v] = map[status];
  return <Badge variant={v}>{L(ar, en)}</Badge>;
}

export function ServiceChips({ services }: { services: TenderService[] }) {
  const { serviceLabel } = useTenders();
  return (
    <span className="flex flex-wrap gap-1">
      {services.map((s) => (
        <Badge key={s} variant="outline">
          {serviceLabel(s)}
        </Badge>
      ))}
    </span>
  );
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Private files: each click asks the API for a 5-minute signed link. */
export function FileList({ files }: { files: TenderFile[] }) {
  const { L } = useMarket();
  const [busy, setBusy] = useState<string | null>(null);
  if (!files.length) return null;
  const open = async (f: TenderFile) => {
    setBusy(f.url);
    try {
      const { url } = await tendersApi.fileLink(f.url);
      window.open(url, "_blank", "noopener");
    } catch (err) {
      toast.error(apiError(err, L("تعذّر فتح الملف", "Could not open the file")));
    } finally {
      setBusy(null);
    }
  };
  return (
    <ul className="space-y-1">
      {files.map((f) => (
        <li key={f.url}>
          <button type="button" onClick={() => void open(f)} className="flex items-center gap-2 text-sm text-electric hover:underline">
            {busy === f.url ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
            <span className="truncate">{f.name}</span>
            <span className="text-xs text-muted-foreground">{kb(f.size)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Upload any common document/drawing/image (server checks type and size). */
export function AttachmentsInput({ value, onChange, max = 15 }: { value: TenderFile[]; onChange: (f: TenderFile[]) => void; max?: number }) {
  const { L } = useMarket();
  const ref = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    const added: TenderFile[] = [];
    try {
      for (const file of Array.from(list).slice(0, Math.max(0, max - value.length))) {
        added.push(await tendersApi.upload(file));
      }
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الملف", "Upload failed")));
    } finally {
      setUploading(false);
      onChange([...value, ...added]);
      if (ref.current) ref.current.value = "";
    }
  };
  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {value.map((f) => (
          <li key={f.url} className="flex items-center gap-2 text-sm">
            <Paperclip className="size-4 text-muted-foreground" />
            <span className="truncate">{f.name}</span>
            <span className="text-xs text-muted-foreground">{kb(f.size)}</span>
            <button type="button" aria-label={L("حذف", "Remove")} onClick={() => onChange(value.filter((x) => x.url !== f.url))}>
              <X className="size-4 text-muted-foreground hover:text-destructive" />
            </button>
          </li>
        ))}
      </ul>
      <input
        ref={ref}
        type="file"
        multiple
        hidden
        accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.dwg,.dxf,.zip,.jpg,.jpeg,.png,.webp,.gif"
        onChange={(e) => void pick(e.target.files)}
      />
      <Button type="button" variant="outline" size="sm" disabled={uploading || value.length >= max} onClick={() => ref.current?.click()}>
        {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
        {L("إرفاق ملفات", "Attach files")}
      </Button>
      <p className="text-xs text-muted-foreground">
        {L("PDF، Excel، Word، DWG، ZIP أو صور — حتى 15 ميجابايت للملف. الملفات خاصة ولا يراها إلا من يحق له.", "PDF, Excel, Word, DWG, ZIP or images — up to 15 MB each. Files are private.")}
      </p>
    </div>
  );
}

/**
 * Pay a fee: wallet (instant) or bank transfer + receipt (finance confirms).
 * `onPay` calls /tenders/:id/pay or /bidder/tenders/:id/join.
 */
export function FeePanel({
  amount,
  currency,
  decimals,
  pending,
  onPay,
  onChanged,
  title,
}: {
  amount: number;
  currency: string;
  decimals: number;
  pending: TenderPayment | null;
  onPay: (m: PayMethod) => Promise<{ bankDetails: BankDetails | null; payment: TenderPayment | null }>;
  onChanged: () => void;
  title: string;
}) {
  const { L, money } = useMarket();
  const [busy, setBusy] = useState<PayMethod | "receipt" | null>(null);
  const [bank, setBank] = useState<BankDetails | null>(null);
  const [payment, setPayment] = useState<TenderPayment | null>(pending);
  const fileRef = useRef<HTMLInputElement>(null);

  const pay = async (m: PayMethod) => {
    setBusy(m);
    try {
      const r = await onPay(m);
      if (m === "BANK_TRANSFER") {
        setBank(r.bankDetails);
        setPayment(r.payment);
      } else onChanged();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر الدفع", "Payment failed")));
    } finally {
      setBusy(null);
    }
  };

  const receipt = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f || !payment) return;
    setBusy("receipt");
    try {
      const { url } = await apiClient.uploadReceipt(f);
      setPayment(await tendersApi.submitReceipt(payment.id, url));
      toast.success(L("استلمنا الإيصال، وسنراجعه قريبًا", "Receipt received; we will review it soon"));
      onChanged();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الإيصال", "Could not upload the receipt")));
    } finally {
      setBusy(null);
    }
  };

  if (payment?.status === "RECEIPT_SUBMITTED") {
    return (
      <Card className="p-4 text-sm">
        {L("إيصال التحويل قيد المراجعة. سنُعلمك فور تأكيده.", "Your transfer receipt is under review. We will notify you once confirmed.")}{" "}
        <span className="text-muted-foreground">({payment.referenceCode})</span>
      </Card>
    );
  }

  if (amount <= 0) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="font-semibold">{title}: {L("مجانًا", "Free")}</p>
        <Button variant="electric" disabled={!!busy} onClick={() => void pay("WALLET")}>
          {busy && <Loader2 className="animate-spin" />}
          {L("متابعة", "Continue")}
        </Button>
      </Card>
    );
  }

  return (
    <Card className="space-y-3 p-4">
      <p className="font-semibold">
        {title}: {money(amount, currency, decimals)}
      </p>
      {payment?.status === "REJECTED" && payment.rejectionReason && (
        <p className="text-sm text-destructive">{L("رُفض الإيصال السابق: ", "Previous receipt rejected: ")}{payment.rejectionReason}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="electric" disabled={!!busy} onClick={() => void pay("WALLET")}>
          {busy === "WALLET" ? <Loader2 className="animate-spin" /> : <Wallet />}
          {L("الدفع من المحفظة", "Pay from wallet")}
        </Button>
        <Button variant="outline" disabled={!!busy} onClick={() => void pay("BANK_TRANSFER")}>
          {busy === "BANK_TRANSFER" ? <Loader2 className="animate-spin" /> : <Landmark />}
          {L("تحويل بنكي", "Bank transfer")}
        </Button>
      </div>
      {(bank || (payment && payment.status === "PENDING")) && (
        <div className="space-y-2 rounded-md bg-muted/50 p-3 text-sm">
          {bank && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {bank.bankName && (<><dt className="text-muted-foreground">{L("البنك", "Bank")}</dt><dd>{bank.bankName}</dd></>)}
              {bank.accountName && (<><dt className="text-muted-foreground">{L("اسم الحساب", "Account name")}</dt><dd>{bank.accountName}</dd></>)}
              {bank.accountNumber && (<><dt className="text-muted-foreground">{L("رقم الحساب", "Account no.")}</dt><dd dir="ltr">{bank.accountNumber}</dd></>)}
              {bank.iban && (<><dt className="text-muted-foreground">IBAN</dt><dd dir="ltr">{bank.iban}</dd></>)}
              {bank.instapay && (<><dt className="text-muted-foreground">InstaPay</dt><dd dir="ltr">{bank.instapay}</dd></>)}
            </dl>
          )}
          {payment && (
            <p>
              {L("اكتب هذا المرجع في ملاحظات التحويل: ", "Write this reference in the transfer note: ")}
              <strong dir="ltr">{payment.referenceCode}</strong>
            </p>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void receipt(e.target.files)} />
          <Button size="sm" variant="outline" disabled={!payment || busy === "receipt"} onClick={() => fileRef.current?.click()}>
            {busy === "receipt" ? <Loader2 className="animate-spin" /> : <Upload />}
            {L("رفع صورة الإيصال", "Upload the receipt")}
          </Button>
        </div>
      )}
    </Card>
  );
}
