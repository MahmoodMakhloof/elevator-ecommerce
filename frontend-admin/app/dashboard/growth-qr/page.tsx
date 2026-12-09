"use client";

/**
 * GROWTH — QR stickers. Two kinds: a shop sticker (requests from it are counted for that
 * trader) and a general one with a campaign name (machine rooms, flyers). The sticker
 * encodes https://<site>/q/<code>; a scan is recorded and the visitor lands on the quick
 * request page. Download as SVG/PNG, or print (the browser's «Save as PDF» makes a PDF).
 * API: GET/POST /admin/growth/qr, PATCH /admin/growth/qr/:id.
 */

import { useState } from "react";
import { Download, Printer, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { growthQr, QR_KIND_AR, type GrowthQr, type QrKind } from "@/lib/growth-qr";
import { useAsync } from "@/lib/use-async";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");

function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function svgOf(code: string): SVGSVGElement | null {
  return document.querySelector<SVGSVGElement>(`[data-qr-svg="${code}"] svg`);
}

function downloadSvg(code: string) {
  const el = svgOf(code);
  if (!el) return;
  download(`montra-qr-${code}.svg`, new Blob([new XMLSerializer().serializeToString(el)], { type: "image/svg+xml" }));
}

function downloadPng(code: string) {
  const el = svgOf(code);
  if (!el) return;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(el)], { type: "image/svg+xml" }));
  img.onload = () => {
    const size = 1200;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    canvas.toBlob((b) => b && download(`montra-qr-${code}.png`, b), "image/png");
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

function Sticker({ q, size }: { q: GrowthQr; size: number }) {
  return (
    <div data-qr-svg={q.code} className="inline-block rounded-lg p-3" style={{ backgroundColor: "white" }}>
      <QRCodeSVG value={q.url} size={size} level="H" marginSize={2} />
    </div>
  );
}

export default function GrowthQrPage() {
  const countries = useCountries();
  const list = useAsync(() => growthQr.list(), []);
  const [kind, setKind] = useState<QrKind>("CAMPAIGN");
  const [label, setLabel] = useState("");
  const [traderId, setTraderId] = useState("");
  const [campaign, setCampaign] = useState("");
  const [countryCode, setCountryCode] = useState("EG");
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState<GrowthQr | null>(null);

  const create = async () => {
    setBusy(true);
    try {
      await growthQr.create({
        kind,
        label: label.trim(),
        countryCode,
        ...(kind === "SHOP" ? { traderId: traderId.trim() } : campaign.trim() ? { campaign: campaign.trim() } : {}),
      });
      setLabel("");
      setTraderId("");
      setCampaign("");
      toast.success("اتعمل الملصق");
      list.reload?.();
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === "string" ? m : "مقدرناش نعمل الملصق");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (q: GrowthQr) => {
    try {
      await growthQr.update(q.id, { isActive: !q.isActive });
      list.reload?.();
    } catch {
      toast.error("فشل التعديل");
    }
  };

  const print = (q: GrowthQr) => {
    setPrinting(q);
    setTimeout(() => window.print(), 150);
  };

  const canCreate = label.trim().length >= 2 && (kind === "CAMPAIGN" || traderId.trim().length > 0);

  return (
    <div className="space-y-5">
      <style>{`@media print{body *{visibility:hidden}.qr-print,.qr-print *{visibility:visible}.qr-print{position:fixed;inset:0;display:flex!important;align-items:center;justify-content:center;background:white}}`}</style>
      <PageHeader
        title="ملصقات QR"
        description="ملصق للمحل: الطلبات اللي تيجي منه بتتحسب على التاجر. وملصق عام: لغرف الماكينات والإعلانات المطبوعة. اللي بيمسح بيروح لصفحة الطلب السريع، والمصدر بيتسجّل على الطلب والحساب."
      />

      <Section title="ملصق جديد">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="qr-kind">النوع</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as QrKind)}>
              <SelectTrigger id="qr-kind" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(QR_KIND_AR) as QrKind[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {QR_KIND_AR[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="qr-label">الاسم (للإدارة فقط)</Label>
            <Input id="qr-label" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
          </div>
          {kind === "SHOP" ? (
            <div className="space-y-1">
              <Label htmlFor="qr-trader">معرّف التاجر (من صفحة التاجر)</Label>
              <Input id="qr-trader" dir="ltr" value={traderId} onChange={(e) => setTraderId(e.target.value)} />
            </div>
          ) : (
            <div className="space-y-1">
              <Label htmlFor="qr-campaign">كود الحملة (إنجليزي، اختياري)</Label>
              <Input id="qr-campaign" dir="ltr" value={campaign} maxLength={80} onChange={(e) => setCampaign(e.target.value.replace(/[^A-Za-z0-9_-]/g, ""))} />
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="qr-country">الدولة</Label>
            <CountrySelect id="qr-country" value={countryCode} onChange={setCountryCode} countries={countries} />
          </div>
        </div>
        <Button className="mt-3" disabled={!canCreate || busy} onClick={() => void create()}>
          <QrCode className="size-4" /> إنشاء الملصق
        </Button>
      </Section>

      <Section title="الملصقات">
        {list.loading ? (
          <LoadingState />
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : !list.data?.length ? (
          <EmptyState title="لسه مفيش ملصقات" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>QR</TableHead>
                <TableHead>الاسم</TableHead>
                <TableHead>النوع</TableHead>
                <TableHead>مسح</TableHead>
                <TableHead>طلبات</TableHead>
                <TableHead>تسجيلات</TableHead>
                <TableHead>آخر مسح</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.map((q) => (
                <TableRow key={q.id} className={q.isActive ? "" : "opacity-60"}>
                  <TableCell>
                    <Sticker q={q} size={72} />
                  </TableCell>
                  <TableCell>
                    <div className="font-semibold">{q.label}</div>
                    <div dir="ltr" className="text-xs text-muted-foreground">
                      {q.code}
                      {q.campaign ? ` · ${q.campaign}` : ""}
                    </div>
                  </TableCell>
                  <TableCell>{QR_KIND_AR[q.kind]}</TableCell>
                  <TableCell>{n(q.scans)}</TableCell>
                  <TableCell>{n(q.requests)}</TableCell>
                  <TableCell>{n(q.signups)}</TableCell>
                  <TableCell>{q.lastScanAt ? <DateText value={q.lastScanAt} /> : "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => print(q)}>
                        <Printer className="size-4" /> طباعة / PDF
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadSvg(q.code)}>
                        <Download className="size-4" /> SVG
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadPng(q.code)}>
                        <Download className="size-4" /> PNG
                      </Button>
                      <Button size="sm" variant={q.isActive ? "outline" : "default"} onClick={() => void toggle(q)}>
                        {q.isActive ? "إيقاف" : "تفعيل"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      {printing ? (
        <div className="qr-print hidden flex-col items-center gap-4 text-center" dir="rtl">
          <div className="text-4xl font-extrabold">محتاج قطعة مصعد؟</div>
          <div className="text-2xl">امسح الكود وصوّر القطعة، وهتوصلك عروض من التجار</div>
          <div className="[&_svg]:!size-[420px]">
            <Sticker q={printing} size={420} />
          </div>
          <div dir="ltr" className="text-xl">
            {printing.url.replace(/^https?:\/\//, "")}
          </div>
          <div className="text-lg text-muted-foreground">مونترا</div>
        </div>
      ) : null}
    </div>
  );
}
