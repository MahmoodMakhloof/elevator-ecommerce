"use client";

/** One product: its pictures (upload, order, make a professional one), its data, and who sells it. */
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, ChevronRight, ExternalLink, FileText, ListChecks, Pencil, Store } from "lucide-react";
import { toast } from "react-hot-toast";

import { DateText, EmptyState, ErrorState, InfoList, InfoRow, LoadingState, Money, PageHeader, ResponsiveTable, Section, StatusBadge } from "@/components/admin";
import { PicturesCard } from "@/components/pictures/PicturesCard";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { apiClient } from "@/lib/api/client";
import { formatNumber } from "@/lib/format/format";
import { apiErrorText, arabicName } from "@/lib/i18n";
import { itemsAddress, neighbours } from "@/lib/items/list-memory";
import { siteOrigin } from "@/lib/site-origin";
import type { ItemDetails } from "@/lib/types";
import { useAsync } from "@/lib/use-async";

export default function ItemPage() {
  const { id } = useParams<{ id: string }>();
  const { data: item, error, reload, setData } = useAsync(() => apiClient.getItem(id), [id]);
  const back = itemsAddress();
  const { previous, next } = neighbours(id);

  if (!item || item.id !== id) {
    return (
      <div>
        <PageHeader title="الصنف" backHref={back} backLabel="الأصناف" />
        {error ? <ErrorState error={error} title="تعذّر تحميل الصنف" onRetry={reload} /> : <LoadingState variant="detail" />}
      </div>
    );
  }

  const name = item.nameAr || item.name;
  const patch = (changes: Partial<ItemDetails>) => setData((prev) => (prev ? { ...prev, ...changes } : prev));

  return (
    <div>
      <PageHeader
        title={name}
        description={item.nameAr && item.nameAr !== item.name ? <bdi dir="ltr">{item.name}</bdi> : undefined}
        backHref={back}
        backLabel="الأصناف"
        meta={<StatusBadge status={item.isActive ? "ACTIVE" : "INACTIVE"} label={item.isActive ? "ظاهر في المتجر" : "مخفي"} />}
        actions={
          <>
            {item.isActive ? (
              <Button variant="outline" asChild>
                <a href={`${siteOrigin()}/items/${encodeURIComponent(item.slug || item.id)}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" />
                  عرض في الموقع
                </a>
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href={`/dashboard/items/${item.id}/edit`}>
                <Pencil aria-hidden="true" />
                تعديل البيانات
              </Link>
            </Button>
            {previous || next ? (
              <span className="flex gap-1">
                <Neighbour id={previous} label="الصنف السابق"><ChevronRight aria-hidden="true" /></Neighbour>
                <Neighbour id={next} label="الصنف التالي"><ChevronLeft aria-hidden="true" /></Neighbour>
              </span>
            ) : null}
          </>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <PicturesCard
            kind="ITEM"
            id={item.id}
            name={name}
            pictures={item.images ?? []}
            studioPicture={item.studioImage}
            onChange={(images) => {
              patch({ images });
              void reload();
            }}
          />
        </div>
        <div className="space-y-4 lg:col-span-3">
          <Details item={item} onChange={patch} />
          <Offers item={item} />
          <Specs item={item} />
          <Description item={item} />
        </div>
      </div>
    </div>
  );
}

/** The product before or after this one in the list it was opened from. */
function Neighbour({ id, label, children }: { id?: string; label: string; children: React.ReactNode }) {
  if (!id) {
    return (
      <Button variant="outline" size="icon" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="outline" size="icon" asChild>
      <Link href={`/dashboard/items/${id}`} aria-label={label} title={label}>
        {children}
      </Link>
    </Button>
  );
}

function Details({ item, onChange }: { item: ItemDetails; onChange: (c: Partial<ItemDetails>) => void }) {
  const [saving, setSaving] = useState(false);
  const setActive = async (isActive: boolean) => {
    setSaving(true);
    try {
      await apiClient.updateItem(item.id, { isActive });
      onChange({ isActive });
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setSaving(false);
    }
  };
  const size = [item.length, item.width, item.height].every(Boolean) ? `${item.length} × ${item.width} × ${item.height} سم` : null;
  return (
    <Section title="بيانات الصنف" icon={<FileText />}>
      <InfoList className="-my-3">
        <InfoRow
          label="التصنيف"
          value={
            item.category ? (
              <Link href={`/dashboard/categories/${item.category.id}`} className="text-primary hover:underline">
                {[item.category.parent, item.category].filter(Boolean).map((c) => arabicName(c)).join(" › ")}
              </Link>
            ) : null
          }
        />
        <InfoRow label="العلامة التجارية" value={item.brandRef?.nameAr || item.brandRef?.name || item.brand} />
        <InfoRow label="رقم القطعة" value={item.mpn} ltr copyable />
        {item.oemPartNumbers?.length ? <InfoRow label="أرقام OEM البديلة" value={item.oemPartNumbers.join("، ")} ltr /> : null}
        {size ? <InfoRow label="أبعاد الشحن" value={size} /> : null}
        {item.weight ? <InfoRow label="الوزن" value={`${formatNumber(item.weight)} كجم`} /> : null}
        <InfoRow label="ظاهر في المتجر" value={<Switch checked={item.isActive} disabled={saving} onCheckedChange={(v) => void setActive(v)} aria-label="ظاهر في المتجر" />} />
        <InfoRow label="أضيف في" value={<DateText value={item.createdAt} />} />
      </InfoList>
    </Section>
  );
}

type Offer = ItemDetails["supplierListings"][number];

function Offers({ item }: { item: ItemDetails }) {
  return (
    <Section title="عروض الموردين" icon={<Store />} description={item.supplierListings.length ? `${formatNumber(item.supplierListings.length)} من الموردين، الأرخص أولًا` : undefined} flush={item.supplierListings.length > 0}>
      {item.supplierListings.length ? (
        <ResponsiveTable<Offer>
          data={item.supplierListings}
          getRowKey={(o) => o.id}
          rowHref={(o) => `/dashboard/traders/${o.supplier.id}`}
          columns={[
            { key: "supplier", header: "المورد", mobile: "title", cell: (o) => <span className="font-medium">{o.supplier.companyName}</span> },
            { key: "price", header: "سعر المورد", cell: (o) => <Money amount={o.supplierPrice} /> },
            { key: "stock", header: "المتاح", cell: (o) => <span className="numeric">{formatNumber(Math.max(0, o.stock - o.reservedStock))}</span> },
            { key: "status", header: "الحالة", mobile: "badge", cell: (o) => <StatusBadge status={o.status} /> },
          ]}
        />
      ) : (
        <EmptyState title="لا يبيعه أي مورد بعد" description="يظهر في الموقع بزر طلب عرض سعر بدل السعر." />
      )}
    </Section>
  );
}

function Specs({ item }: { item: ItemDetails }) {
  const rows = Object.entries(item.specifications ?? {}).filter(([, v]) => ["string", "number", "boolean"].includes(typeof v) && String(v).trim());
  if (!rows.length) return null;
  return (
    <Section title="المواصفات" icon={<ListChecks />}>
      <InfoList className="-my-3">
        {rows.map(([k, v]) => (
          <InfoRow key={k} label={k} value={String(v)} />
        ))}
      </InfoList>
    </Section>
  );
}

function Description({ item }: { item: ItemDetails }) {
  const text = item.descriptionAr || item.description;
  if (!text) return null;
  return (
    <Section title="الوصف" icon={<FileText />}>
      <p className="whitespace-pre-line text-sm leading-relaxed">{text}</p>
    </Section>
  );
}
