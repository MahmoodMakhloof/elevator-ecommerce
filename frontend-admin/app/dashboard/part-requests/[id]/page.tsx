"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { useParams } from "next/navigation";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { flag, money, PART_REQUEST_STATUS, place, PRO_TYPE } from "@/lib/market";
import { DateText, ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";
import { HiddenBanner, OfferModerationButton, RequestModerationBar } from "@/components/market/request-moderation";

interface Detail {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  images: string[] | null;
  voiceNoteUrl: string | null;
  brand: string | null;
  quantity: number;
  status: string;
  countryCode: string;
  categoryId: string | null;
  city: string | null;
  createdAt: string;
  expiresAt: string;
  hiddenAt: string | null;
  hiddenReason: string | null;
  redispatchedAt: string | null;
  region: { nameAr: string } | null;
  country: { nameAr: string; currency: string; currencyDecimals: number };
  category: { name: string; nameAr: string | null } | null;
  user: { name: string; loginPhone: string | null; phone: string | null; proType: string | null; proCompanyName: string | null };
  offers: Array<{
    id: string;
    options: Array<{ label: string; price: number }>;
    currency: string;
    status: string;
    createdAt: string;
    hiddenAt: string | null;
    hiddenReason: string | null;
    trader: { id: string; companyName: string; countryCode: string };
    reveals: Array<{ createdAt: string }>;
    reviews: Array<{ rating: number; comment: string | null }>;
  }>;
  dispatches: Array<{
    id: string;
    createdAt: string;
    pushSentAt: string | null;
    seenAt: string | null;
    whatsappAt: string | null;
    declinedAt: string | null;
    invitedById?: string | null;
    trader: { id: string; companyName: string };
  }>;
}

/** One request: who it reached, who saw it, who answered and who was contacted. */
export default function PartRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useAsync(() => apiClient.getPartRequest(id) as Promise<Detail>, [id]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <LoadingState variant="detail" />;
  const r = data;
  const dec = r.country.currencyDecimals;

  return (
    <div className="space-y-5">
      <PageHeader
        title={r.title}
        backHref="/dashboard/part-requests"
        description={`${r.reference} · ${flag(r.countryCode)} ${place(r)} · ${PART_REQUEST_STATUS[r.status] ?? r.status}`}
        actions={<RequestModerationBar request={r} onChanged={reload} />}
      />

      <HiddenBanner hiddenAt={r.hiddenAt} reason={r.hiddenReason} what="الطلب" />

      <Section title="الطلب">
        <div className="space-y-3 text-sm">
          <p>
            <span className="font-semibold">{r.user.name}</span> · <span dir="ltr">{r.user.loginPhone ?? r.user.phone}</span>
            {r.user.proType && (
              <span className="ms-2 text-success">
                {PRO_TYPE[r.user.proType]} موثّق{r.user.proCompanyName ? ` (${r.user.proCompanyName})` : ""}
              </span>
            )}
          </p>
          {r.images?.length ? (
            <div className="flex flex-wrap gap-2">
              {r.images.map((src) => (
                <a key={src} href={src} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="size-24 rounded-md border object-cover" />
                </a>
              ))}
            </div>
          ) : null}
          {r.voiceNoteUrl && <audio controls src={r.voiceNoteUrl} className="h-10" />}
          {r.description && <p className="whitespace-pre-line">{r.description}</p>}
          <p className="text-muted-foreground">
            {r.category ? `${r.category.nameAr || r.category.name} · ` : "بدون قسم · "}
            {r.brand ? `${r.brand} · ` : ""}الكمية {r.quantity} · أُنشئ <DateText value={r.createdAt} withTime /> · ينتهي <DateText value={r.expiresAt} withTime />
          </p>
        </div>
      </Section>

      <Section title={`العروض (${r.offers.length})`}>
        {r.offers.length === 0 ? (
          <p className="text-sm text-muted-foreground">لا توجد عروض بعد.</p>
        ) : (
          <ul className="divide-y">
            {r.offers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold">
                    <Link href={`/dashboard/traders/${o.trader.id}`} className="hover:underline">
                      {o.trader.companyName}
                    </Link>{" "}
                    {o.trader.countryCode !== r.countryCode && flag(o.trader.countryCode)}
                    {o.hiddenAt && <span className="ms-2 text-xs font-semibold text-destructive">مخفي{o.hiddenReason ? `: ${o.hiddenReason}` : ""}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <DateText value={o.createdAt} relative /> · {o.status}
                    {o.reveals.length > 0 && <span className="ms-2 font-semibold text-success">تواصل معه العميل</span>}
                    {o.reviews[0] && <span className="ms-2">تقييم {o.reviews[0].rating}/5</span>}
                  </p>
                </div>
                <div className="text-end">
                  <OfferModerationButton offer={o} onChanged={reload} />
                  {o.options.map((opt, i) => (
                    <div key={i}>
                      {opt.label && <span className="text-muted-foreground">{opt.label}: </span>}
                      <span className="font-semibold">{money(opt.price, o.currency, dec)}</span>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={`التجار الذين وصلهم الطلب (${r.dispatches.length})`}>
        {r.dispatches.length === 0 ? (
          <p className="text-sm text-warning-text">لم يصل الطلب لأي تاجر — لا يوجد تاجر نشط اختار هذا القسم في هذه الدولة.</p>
        ) : (
          <Table className="w-full text-sm">
            <TableHeader className="text-xs text-muted-foreground">
              <TableRow>
                <TableHead className="py-2 text-start">التاجر</TableHead>
                <TableHead className="py-2 text-start">إشعار التطبيق</TableHead>
                <TableHead className="py-2 text-start">واتساب</TableHead>
                <TableHead className="py-2 text-start">فتح الطلب</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.dispatches.map((d) => (
                <TableRow key={d.id} className="border-t">
                  <TableCell className="py-2">
                    {d.trader.companyName}
                    {d.invitedById && <span className="ms-2 text-xs text-primary">(دعوة من الإدارة)</span>}
                    {d.declinedAt && <span className="ms-2 text-xs text-muted-foreground">(غير متوفر)</span>}
                  </TableCell>
                  <TableCell className="py-2">{d.pushSentAt ? <DateText value={d.pushSentAt} relative /> : "—"}</TableCell>
                  <TableCell className="py-2">{d.whatsappAt ? <DateText value={d.whatsappAt} relative /> : "—"}</TableCell>
                  <TableCell className="py-2">{d.seenAt ? <DateText value={d.seenAt} relative /> : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </div>
  );
}
