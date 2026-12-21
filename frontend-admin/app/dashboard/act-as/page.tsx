"use client";

/**
 * «اشتغل باسم عميل»: someone calls; the admin types the number, the site opens as that customer
 * (or that trader), and everything done there is on their account. A new number gets an account
 * they take over with all its history the first time they sign in with the code.
 */
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageHeader, Section, LoadingState, ErrorState, DateText, ResponsiveTable } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { openActAs } from "@/components/market/ActAsButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient, type ActAsLookup, type ActAsRecent } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";

const ROLE_AR: Record<string, string> = { CUSTOMER: "عميل", TRADER: "تاجر", CABIN_MANUFACTURER: "مصنع كبائن" };

const CUSTOMER_ACTIONS: Array<[string, string]> = [
  ["طلب عرض سعر", "/market"],
  ["اطلب فنيًّا أو شركة", "/technicians/request"],
  ["إعلان في سوق المستعمل", "/used/new"],
  ["مناقصة جديدة", "/tenders/new"],
  ["تصميم كابينة", "/design-cabin"],
  ["شراء من المتجر", "/items"],
  ["طلباته", "/market/requests"],
  ["حسابه", "/profile"],
];

// useSearchParams (?phone= from the WhatsApp inbox) must sit under Suspense.
export default function ActAsPage() {
  return (
    <Suspense fallback={<LoadingState variant="detail" />}>
      <ActAs />
    </Suspense>
  );
}

function ActAs() {
  const params = useSearchParams();
  const countries = useCountries();
  const [phone, setPhone] = useState(params.get("phone") ?? "");
  const [countryCode, setCountryCode] = useState("EG");
  const [name, setName] = useState("");
  const [who, setWho] = useState<ActAsLookup | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<ActAsRecent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    apiClient.actAsRecent().then((r) => { setRows(r); setError(null); }).catch((e) => setError(apiErrorText(e)));
  }, []);
  useEffect(load, [load]);

  const digits = phone.replace(/[^\d٠-٩]/g, "");
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      if (digits.length < 8) {
        setWho(null);
        setLookupError(null);
        return;
      }
      apiClient
        .actAsLookup(phone, countryCode)
        .then((r) => { if (alive) { setWho(r); setLookupError(null); } })
        .catch((e) => { if (alive) { setWho(null); setLookupError(apiErrorText(e)); } });
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [phone, digits.length, countryCode]);

  const isNew = who?.exists === false;
  const ready = !!who?.eligible && (!isNew || name.trim().length >= 2);
  const open = async (app: "client" | "trader", path?: string) => {
    setBusy(true);
    const started = await openActAs({ phone, countryCode, name: name.trim() || undefined, app, path });
    setBusy(false);
    if (started) {
      setWho({ phone: who!.phone, exists: true, eligible: true, id: started.account.id, name: started.account.name, role: started.account.role as ActAsLookup["role"], companyName: started.account.companyName, neverSignedIn: isNew || who?.neverSignedIn });
      load();
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="اشتغل باسم عميل" description="اكتب رقم العميل أو التاجر، والموقع هيفتح كأنك هو. أي حاجة تعملها بتتسجل على حسابه، ولو مالوش حساب بيتفتح باسمه ورقمه." />
      <Section title="مين العميل؟">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="act-phone">رقم الموبايل</Label>
            <Input id="act-phone" type="tel" inputMode="tel" dir="ltr" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01012345678" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="act-country">دولة الرقم</Label>
            <CountrySelect id="act-country" value={countryCode} onChange={setCountryCode} countries={countries} />
          </div>
          {isNew || who?.neverSignedIn ? (
            <div className="space-y-1.5">
              <Label htmlFor="act-name">{isNew ? "اسم العميل" : "اسم العميل (لو لسه من غير اسم)"}</Label>
              <Input id="act-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
            </div>
          ) : null}
        </div>

        <p aria-live="polite" className="mt-4 text-sm">
          {lookupError ? (
            <span className="text-destructive">{lookupError}</span>
          ) : !who ? (
            <span className="text-muted-foreground">اكتب الرقم عشان نشوف ليه حساب ولا لأ.</span>
          ) : !who.eligible ? (
            <span className="text-destructive">الرقم ده حساب موقوف أو حساب إدارة، ومينفعش تشتغل باسمه.</span>
          ) : isNew ? (
            <span>الرقم جديد: هيتفتحله حساب بالاسم ده، ولما يدخل بالكود هيلاقي كل اللي عملته.</span>
          ) : (
            <span>
              <b>{who.companyName ?? who.name}</b> · {ROLE_AR[who.role ?? ""] ?? who.role}
              {who.neverSignedIn ? " · لسه مادخلش بنفسه" : ""}
              {who.id ? <> · <Link className="underline" href={`/dashboard/users/${who.id}`}>صفحته</Link></> : null}
            </span>
          )}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CUSTOMER_ACTIONS.map(([label, path]) => (
            <Button key={path} type="button" variant="outline" disabled={!ready || busy} onClick={() => open("client", path)} className="h-auto min-h-11 whitespace-normal">
              {label}
            </Button>
          ))}
        </div>
        {who?.exists && who.eligible && who.role && who.role !== "CUSTOMER" ? (
          <Button type="button" className="mt-3" disabled={busy} onClick={() => open("trader")}>افتح بوابة التاجر باسمه</Button>
        ) : null}
        <p className="mt-4 text-xs text-muted-foreground">
          الجلسة ساعتين وبتتقفل من زر «إنهاء» فوق الموقع. بيانات الدخول، ربط الواتساب، سحب رصيد المحفظة وفريق العمل بيفضلوا لصاحب الحساب بس، وكل تعديل بيتسجل باسمك.
        </p>
      </Section>

      <Section title="آخر ما اتعمل باسم العملاء">
        {error ? <ErrorState description={error} onRetry={load} /> : !rows ? <LoadingState variant="list" count={4} /> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">لسه مفيش حاجة.</p>
        ) : (
          <ResponsiveTable
            data={rows}
            getRowKey={(r) => r.id}
            columns={[
              { key: "cust", header: "العميل", mobile: "title", cell: (r) => (r.customer ? <Link className="underline" href={`/dashboard/users/${r.customer.id}`}>{r.customer.name ?? "—"}</Link> : "—") },
              { key: "phone", header: "الرقم", mobile: "subtitle", cell: (r) => <span dir="ltr">{r.customer?.phone ?? "—"}</span> },
              { key: "what", header: "العملية", cell: (r) => <span dir="auto">{r.description ?? (r.kind === "START" ? "دخول" : "تعديل")}</span> },
              { key: "by", header: "بواسطة", cell: (r) => r.admin ?? "—" },
              { key: "at", header: "وقت", cell: (r) => <DateText value={r.at} /> },
            ]}
          />
        )}
      </Section>
    </div>
  );
}
