"use client";

/**
 * Tenders in the trader portal: shared pieces (copy, status, service chips,
 * private files, attachments, entry-fee panel). Same behaviour as
 * frontend-client/components/tenders/shared.tsx; plain Tailwind + the portal UI kit.
 */
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { FileText, Landmark, Loader2, Paperclip, Upload, Wallet, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { apiError, tendersApi, type ServiceCategory } from "@/lib/tenders/api";
import { tenderCounts } from "@/lib/tenders/counts";
import type { BankDetails, PayMethod, TenderFile, TenderPayment, TenderStatus } from "@/lib/tenders/types";

export { apiError };

const GROUPS: Array<[ServiceCategory["group"], string, string]> = [
  ["ELEVATOR", "أعمال المصاعد", "Elevator work"],
  ["SITE_WORKS", "أعمال الموقع", "Site works"],
  ["ENGINEERING", "هندسة وتصميم", "Engineering"],
  ["LOGISTICS", "نقل ومعدات", "Transport & equipment"],
];
const FIXED: Record<string, [string, string]> = {
  SUPPLY: ["توريد قطع", "Parts supply"],
  OTHER: ["أخرى", "Other"],
  INSTALLATION: ["تركيب", "Installation"],
  MAINTENANCE: ["صيانة", "Maintenance"],
  REPAIR: ["إصلاح", "Repair"],
  MODERNIZATION: ["تحديث", "Modernization"],
};

const catCache = new Map<string, Promise<ServiceCategory[]>>();
function loadCategories(countryCode?: string | null) {
  const key = countryCode || "*";
  let p = catCache.get(key);
  if (!p) {
    p = tendersApi.categories(countryCode).catch(() => {
      catCache.delete(key);
      return [] as ServiceCategory[];
    });
    catCache.set(key, p);
  }
  return p;
}

export function useCategories(countryCode?: string | null) {
  const [list, setList] = useState<ServiceCategory[]>([]);
  useEffect(() => {
    let off = false;
    void loadCategories(countryCode).then((r) => !off && setList(r));
    return () => {
      off = true;
    };
  }, [countryCode]);
  return list;
}

/** Copy helpers: L(ar, en), money, names, dates, service labels. */
export function useTenders() {
  const { locale } = useI18n();
  const ar = locale !== "en";
  const L = useCallback((a: string, e: string) => (ar ? a : e), [ar]);
  const all = useCategories(null);
  const money = (n: number, currency: string, decimals = 2) => {
    try {
      return new Intl.NumberFormat(ar ? "ar-EG-u-nu-latn" : "en-US", { style: "currency", currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
    } catch {
      return `${n} ${currency}`;
    }
  };
  const name = (row: { nameAr?: string | null; nameEn?: string | null } | null | undefined) =>
    row ? (ar ? row.nameAr || row.nameEn : row.nameEn || row.nameAr) || "" : "";
  const serviceLabel = (s: string) => {
    const cat = all.find((c) => c.slug === s || c.slug === s.toLowerCase());
    if (cat) return name(cat);
    const f = FIXED[s.toUpperCase()];
    return f ? L(f[0], f[1]) : s;
  };
  const date = (iso: string | null | undefined) =>
    iso
      ? new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
      : "—";
  const n = useMemo(() => tenderCounts(ar), [ar]);
  const left = (iso: string) => {
    const ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return L("انتهى الموعد", "Deadline passed");
    const h = Math.floor(ms / 3_600_000);
    return h < 48 ? n.hoursLeft(Math.max(1, h)) : n.daysLeft(Math.floor(h / 24));
  };
  return { L, ar, money, name, serviceLabel, date, left, n };
}

export function TenderStatusBadge({ status }: { status: TenderStatus }) {
  const { L } = useTenders();
  const map: Record<TenderStatus, [string, string, "success" | "neutral" | "warning" | "outline" | "info" | "primary"]> = {
    DRAFT: ["مسودة", "Draft", "neutral"],
    PENDING_PAYMENT: ["بانتظار الدفع", "Awaiting payment", "warning"],
    OPEN: ["تستقبل العروض", "Receiving bids", "success"],
    CLOSED: ["مغلقة — العروض ظاهرة", "Closed — bids open", "info"],
    AWARDED: ["تمت الترسية", "Awarded", "primary"],
    CANCELLED: ["ملغاة", "Cancelled", "outline"],
    EXPIRED_NO_BIDS: ["انتهت دون عروض", "Ended without bids", "outline"],
  };
  const [a, e, v] = map[status];
  return <Badge variant={v}>{L(a, e)}</Badge>;
}

export function ServiceChips({ services }: { services: string[] }) {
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

/** <option>s for the service filter: grouped categories + SUPPLY / OTHER. */
export function ServiceOptions({ countryCode }: { countryCode?: string | null }) {
  const { L, name } = useTenders();
  const list = useCategories(countryCode);
  return (
    <>
      <option value="SUPPLY">{L(...FIXED.SUPPLY)}</option>
      {GROUPS.map(([g, a, e]) => {
        const items = list.filter((c) => c.group === g);
        if (!items.length) return null;
        return (
          <optgroup key={g} label={L(a, e)}>
            {items.map((c) => (
              <option key={c.slug} value={c.slug}>
                {name(c)}
              </option>
            ))}
          </optgroup>
        );
      })}
      <option value="OTHER">{L(...FIXED.OTHER)}</option>
    </>
  );
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Private files: each click asks the API for a 5-minute signed link. */
export function FileList({ files }: { files: TenderFile[] }) {
  const { L } = useTenders();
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

/** Bid attachments (any common document/drawing/image; the server checks type and size). */
export function AttachmentsInput({ value, onChange, max = 10 }: { value: TenderFile[]; onChange: (f: TenderFile[]) => void; max?: number }) {
  const { L } = useTenders();
  const ref = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    const added: TenderFile[] = [];
    try {
      for (const file of Array.from(list).slice(0, Math.max(0, max - value.length))) added.push(await tendersApi.upload(file));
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
        {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
        {L("إرفاق ملفات", "Attach files")}
      </Button>
      <p className="text-xs text-muted-foreground">
        {L("PDF أو Excel أو Word أو DWG أو ZIP أو صور، حتى 15 ميغابايت للملف. الملفات خاصة.", "PDF, Excel, Word, DWG, ZIP or images, up to 15 MB each. Files are private.")}
      </p>
    </div>
  );
}

/** Entry fee: wallet (instant) or bank transfer + receipt (finance confirms). */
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
  const { L, money } = useTenders();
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
      const { url } = await tendersApi.uploadReceipt(f);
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
        <span className="text-muted-foreground" dir="ltr">({payment.referenceCode})</span>
      </Card>
    );
  }

  if (amount <= 0) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="font-semibold">
          {title}: {L("مجانًا", "Free")}
        </p>
        <Button variant="electric" disabled={!!busy} onClick={() => void pay("WALLET")}>
          {busy && <Loader2 className="size-4 animate-spin" />}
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
        <p className="text-sm text-destructive">
          {L("رُفض الإيصال السابق: ", "Previous receipt rejected: ")}
          {payment.rejectionReason}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="electric" disabled={!!busy} onClick={() => void pay("WALLET")}>
          {busy === "WALLET" ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
          {L("الدفع من المحفظة", "Pay from wallet")}
        </Button>
        <Button variant="outline" disabled={!!busy} onClick={() => void pay("BANK_TRANSFER")}>
          {busy === "BANK_TRANSFER" ? <Loader2 className="size-4 animate-spin" /> : <Landmark className="size-4" />}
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
            {busy === "receipt" ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            {L("رفع صورة الإيصال", "Upload the receipt")}
          </Button>
        </div>
      )}
    </Card>
  );
}
