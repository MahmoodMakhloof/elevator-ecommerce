"use client";

import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { CabinManufacturerDetail } from "@/lib/types/cabin-manufacturer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Boxes,
  Building2,
  Eye,
  Layers,
  Loader2,
  Phone,
  Power,
  Receipt,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { formatNumber } from "@/lib/format/format";
import { ManufacturerBadges } from "@/components/cabin/manufacturer-badges";
import {
  DateText,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  Money,
  PageHeader,
  Section,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

type ApiError = { response?: { data?: { message?: unknown }; status?: number }; message?: string };
const reason = (e: unknown) => {
  const err = e as ApiError;
  return arabicErrorMessage(err.response?.data?.message ?? err.message, err.response?.status);
};

export default function CabinManufacturerDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [factory, setFactory] = useState<CabinManufacturerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const { confirm, confirmDialog } = useConfirm();
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [company, setCompany] = useState({
    companyName: "",
    description: "",
    commercialRecord: "",
    taxId: "",
  });
  const [contact, setContact] = useState({
    phone: "",
    address: "",
    city: "",
    governorate: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data: CabinManufacturerDetail = await apiClient.getCabinManufacturer(id);
      setFactory(data);
      setCompany({
        companyName: data.companyName || "",
        description: data.description || "",
        commercialRecord: data.commercialRecord || "",
        taxId: data.taxId || "",
      });
      setContact({
        phone: data.phone || "",
        address: data.address || "",
        city: data.city || "",
        governorate: data.governorate || "",
      });
    } catch (e) {
      // The page shows ErrorState with a retry (and a back link) instead of bouncing to the list.
      setLoadError(e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (data: Record<string, unknown>, successMessage: string) => {
    setSaving(true);
    try {
      await apiClient.updateCabinManufacturer(id, data);
      toast.success(successMessage);
      await load();
    } catch (e) {
      toast.error(`تعذّر حفظ التغييرات: ${reason(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const { confirmed } = await confirm({
      title: "حذف مصنع الكبائن وحسابه؟",
      description: "لا يمكن التراجع عن هذا الإجراء.",
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;
    setDeleting(true);
    try {
      await apiClient.deleteCabinManufacturer(id);
      toast.success("تم حذف مصنع الكبائن");
      router.push("/dashboard/cabin-manufacturers");
    } catch (e) {
      // A 409 names the orders and designs that block deletion — show it verbatim.
      toast.error(`تعذّر حذف مصنع الكبائن: ${reason(e)}`);
    } finally {
      setDeleting(false);
    }
  };


  const header = (title: ReactNode, description?: ReactNode) => (
    <PageHeader
      title={title}
      description={description}
      backHref="/dashboard/cabin-manufacturers"
      backLabel="مصانع الكبائن"
    />
  );

  if (!factory) {
    return (
      <div>
        {header("تفاصيل المصنع")}
        {loading ? <LoadingState variant="detail" /> : <ErrorState error={loadError} onRetry={load} />}
      </div>
    );
  }

  return (
    <div>
      {header(
        factory.companyName,
        <>
          {factory.user?.name}
          {factory.user?.email ? (
            <>
              {" · "}
              <bdi dir="ltr">{factory.user.email}</bdi>
            </>
          ) : null}
        </>,
      )}

      <div className="flex flex-col gap-6">
        <Section title="حالة الظهور للعملاء" icon={<Eye />}>
          <div className="flex flex-col gap-4">
            <ManufacturerBadges factory={factory} showPricing={false} />

            {!factory.publiclyVisible && factory.visibilityBlockers.length > 0 && (
              <ul className="list-disc ps-5 text-sm text-muted-foreground">
                {factory.visibilityBlockers.map((blocker) => (
                  <li key={blocker}>{blocker}</li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={saving}
                onClick={() =>
                  save(
                    { isActive: !factory.isActive },
                    factory.isActive ? "تم إلغاء تفعيل المصنع" : "تم تفعيل المصنع"
                  )
                }
              >
                <Power aria-hidden="true" />
                {factory.isActive ? "إلغاء التفعيل" : "تفعيل"}
              </Button>
              <Button
                variant="outline"
                disabled={saving}
                onClick={() =>
                  save(
                    { isVerified: !factory.isVerified },
                    factory.isVerified ? "تم إلغاء التوثيق" : "تم توثيق المصنع"
                  )
                }
              >
                <BadgeCheck aria-hidden="true" />
                {factory.isVerified ? "إلغاء التوثيق" : "توثيق"}
              </Button>
              <Button
                variant={factory.isFoundingFactory ? "default" : "outline"}
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    if (factory.isFoundingFactory) await apiClient.revokeFounding(id, "FACTORY");
                    else await apiClient.grantFounding(id, "FACTORY");
                    toast.success(factory.isFoundingFactory ? "تم سحب صفة الشريك المؤسس" : "أصبح المصنع شريكًا مؤسسًا");
                    await load();
                  } catch (e) {
                    toast.error(`تعذّر التنفيذ: ${reason(e)}`);
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                <Award aria-hidden="true" />
                {factory.isFoundingFactory ? "شريك مؤسس · سحب الصفة" : "منح صفة شريك مؤسس"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              المصنع المؤسس تظهر له شارة «شريك مؤسس» وتكون له الأولوية بين المصانع المتساوية في السعر عند عرض الطلبات. لا يتغير أي سعر.
              العدد المتاح لكل دولة من صفحة «الشركاء المؤسسون».
              {factory.isFoundingFactory && factory.foundingFactoryUntil ? (
                <>
                  {" "}تنتهي فترة التأسيس في <DateText value={factory.foundingFactoryUntil} />.
                </>
              ) : null}
            </p>
          </div>
        </Section>

        <Section title="بيانات الشركة" icon={<Building2 />}>
          <div className="flex flex-col gap-4">
            <div className="space-y-2">
              <Label htmlFor="companyName">اسم الشركة</Label>
              <Input
                id="companyName"
                value={company.companyName}
                onChange={(e) => setCompany({ ...company, companyName: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">الوصف</Label>
              <Textarea
                id="description"
                rows={3}
                value={company.description}
                onChange={(e) => setCompany({ ...company, description: e.target.value })}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="commercialRecord">السجل التجاري</Label>
                <Input
                  id="commercialRecord"
                  value={company.commercialRecord}
                  onChange={(e) => setCompany({ ...company, commercialRecord: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="taxId">الرقم الضريبي</Label>
                <Input
                  id="taxId"
                  value={company.taxId}
                  onChange={(e) => setCompany({ ...company, taxId: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button disabled={saving} onClick={() => save(company, "تم حفظ بيانات الشركة")}>
                {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                حفظ بيانات الشركة
              </Button>
            </div>
          </div>
        </Section>

        <Section title="بيانات التواصل" icon={<Phone />}>
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ownerName">المالك</Label>
                <Input id="ownerName" value={factory.user?.name || ""} disabled />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ownerEmail">بريد الحساب</Label>
                <Input id="ownerEmail" dir="ltr" value={factory.user?.email || ""} disabled />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">الهاتف</Label>
                <Input
                  id="phone"
                  dir="ltr"
                  inputMode="tel"
                  value={contact.phone}
                  onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="address">العنوان</Label>
                <Input
                  id="address"
                  value={contact.address}
                  onChange={(e) => setContact({ ...contact, address: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="city">المدينة</Label>
                <Input
                  id="city"
                  value={contact.city}
                  onChange={(e) => setContact({ ...contact, city: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="governorate">المحافظة</Label>
                <Input
                  id="governorate"
                  value={contact.governorate}
                  onChange={(e) => setContact({ ...contact, governorate: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button disabled={saving} onClick={() => save(contact, "تم حفظ بيانات التواصل")}>
                {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                حفظ بيانات التواصل
              </Button>
            </div>
          </div>
        </Section>

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="الكتالوج" description="يديره المصنع من بوابة الموردين." icon={<Layers />}>
            <div className="flex flex-col gap-4">
              {(
                [
                  ["الخامات", factory.catalog.materials],
                  ["الأرضيات", factory.catalog.floorOptions],
                  ["أنواع الأبواب", factory.catalog.doorStyles],
                ] as const
              ).map(([label, entries]) => (
                <div key={label} className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    {label} <span className="numeric text-muted-foreground">({formatNumber(entries.length)})</span>
                  </p>
                  {entries.length === 0 ? (
                    <p className="text-sm text-muted-foreground">لا توجد بيانات بعد.</p>
                  ) : (
                    <ul className="space-y-1">
                      {entries.map((entry) => (
                        <li key={entry.id} className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                          <span>{entry.name}</span>
                          {entry.kind && (
                            <bdi dir="ltr" className="text-xs uppercase">
                              {entry.kind}
                            </bdi>
                          )}
                          {!entry.isActive && <StatusBadge status="INACTIVE" dot={false} />}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </Section>

          <Section title="التسعير" icon={<Receipt />}>
            {!factory.pricing ? (
              <p className="text-sm text-muted-foreground">
                لا توجد بيانات تسعير — لا يمكن لهذا المصنع تقديم عرض بعد.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {!factory.pricing.isActive && <StatusBadge status="INACTIVE" />}
                <InfoList>
                  <InfoRow label="السعر الأساسي" value={<Money amount={factory.pricing.basePrice} />} />
                  <InfoRow label="لكل م³" value={<Money amount={factory.pricing.pricePerCubicMeter} />} />
                  <InfoRow label="لكل باب إضافي" value={<Money amount={factory.pricing.pricePerExtraDoor} />} />
                  <InfoRow label="مدة التنفيذ" value={`${formatNumber(factory.pricing.leadTimeDays)} أيام`} />
                  <InfoRow label="العملة" value={arabicLabel(factory.pricing.currency)} />
                </InfoList>
              </div>
            )}
          </Section>
        </div>

        <Section
          title={
            <>
              آخر طلبات الكبائن{" "}
              <span className="numeric font-normal text-muted-foreground">({formatNumber(factory.counts.orders)})</span>
            </>
          }
          icon={<Boxes />}
          flush
        >
          {factory.recentOrders.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground sm:p-5">لا توجد طلبات كبائن بعد.</p>
          ) : (
            <ul className="divide-y divide-border">
              {factory.recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/dashboard/cabin-orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
                  >
                    <bdi dir="ltr" className="font-mono font-medium text-foreground">
                      {order.orderNumber || order.id.slice(0, 8)}
                    </bdi>
                    <StatusBadge status={order.status} />
                    <Money amount={order.totalPrice} className="font-semibold" />
                    <DateText value={order.createdAt} className="text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title={<span className="text-destructive">إجراءات حساسة</span>}
          icon={<AlertTriangle />}
          className="border-destructive/40"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              لا يمكن حذف مصنع مرتبط بطلبات أو تصميمات محفوظة؛ يمكنك إلغاء تفعيله.
            </p>
            <Button variant="destructive" onClick={remove} disabled={deleting}>
              {deleting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
              حذف المصنع
            </Button>
          </div>
        </Section>
      </div>

      {confirmDialog}
    </div>
  );
}
