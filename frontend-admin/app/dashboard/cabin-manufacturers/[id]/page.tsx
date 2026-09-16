"use client";

import { arabicLabel } from "@/lib/i18n";
import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { CabinManufacturerDetail } from "@/lib/types/cabin-manufacturer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowLeft,
  Loader2,
  Eye,
  EyeOff,
  Power,
  BadgeCheck,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";

const money = (value: string | number) =>
  new Intl.NumberFormat("ar-EG", {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: 0, maximumFractionDigits: 0,
  }).format(Number(value));

export default function CabinManufacturerDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [factory, setFactory] = useState<CabinManufacturerDetail | null>(null);
  const [loading, setLoading] = useState(true);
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
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "تعذر تحميل مصنع الكبائن"
      );
      router.push("/dashboard/cabin-manufacturers");
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (data: Record<string, unknown>, successMessage: string) => {
    setSaving(true);
    try {
      await apiClient.updateCabinManufacturer(id, data);
      toast.success(successMessage);
      await load();
    } catch (error: any) {
      const raw = error?.response?.data?.message;
      toast.error(
        (Array.isArray(raw) ? raw.join(", ") : raw) || "تعذر حفظ التغييرات"
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        "حذف مصنع الكبائن وحسابه؟ لا يمكن التراجع عن هذا الإجراء."
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await apiClient.deleteCabinManufacturer(id);
      toast.success("تم حذف مصنع الكبائن");
      router.push("/dashboard/cabin-manufacturers");
    } catch (error: any) {
      // A 409 names the orders and designs that block deletion — show it verbatim.
      toast.error(
        error?.response?.data?.message || "تعذر حذف مصنع الكبائن"
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!factory) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/cabin-manufacturers">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">{factory.companyName}</h1>
          <p className="text-muted-foreground mt-1">
            {factory.user?.name} · {factory.user?.email}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>حالة الظهور للعملاء</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {factory.publiclyVisible ? (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                <Eye className="h-3 w-3 me-1" />
                ظاهر للعملاء
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300">
                <EyeOff className="h-3 w-3 me-1" />
                مخفي عن العملاء
              </Badge>
            )}
            <Badge variant={factory.isActive ? "default" : "secondary"}>
              {factory.isActive ? "نشط" : "غير نشط"}
            </Badge>
            {factory.isVerified && (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                موثّق
              </Badge>
            )}
          </div>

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
              <Power className="h-4 w-4 me-2" />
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
              <BadgeCheck className="h-4 w-4 me-2" />
              {factory.isVerified ? "إلغاء التوثيق" : "توثيق"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>بيانات الشركة</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="companyName">اسم الشركة</Label>
            <Input
              id="companyName"
              value={company.companyName}
              onChange={(e) =>
                setCompany({ ...company, companyName: e.target.value })
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">الوصف</Label>
            <Textarea
              id="description"
              rows={3}
              value={company.description}
              onChange={(e) =>
                setCompany({ ...company, description: e.target.value })
              }
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="commercialRecord">السجل التجاري</Label>
              <Input
                id="commercialRecord"
                value={company.commercialRecord}
                onChange={(e) =>
                  setCompany({ ...company, commercialRecord: e.target.value })
                }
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
            <Button
              disabled={saving}
              onClick={() => save(company, "تم حفظ بيانات الشركة")}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
              ) : null}
              حفظ بيانات الشركة
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>بيانات التواصل</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>المالك</Label>
              <Input value={factory.user?.name || ""} disabled />
            </div>
            <div className="space-y-2">
              <Label>بريد الحساب</Label>
              <Input value={factory.user?.email || ""} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">الهاتف</Label>
              <Input
                id="phone"
                value={contact.phone}
                onChange={(e) => setContact({ ...contact, phone: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">العنوان</Label>
              <Input
                id="address"
                value={contact.address}
                onChange={(e) =>
                  setContact({ ...contact, address: e.target.value })
                }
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
                onChange={(e) =>
                  setContact({ ...contact, governorate: e.target.value })
                }
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              disabled={saving}
              onClick={() => save(contact, "تم حفظ بيانات التواصل")}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
              ) : null}
              حفظ بيانات التواصل
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>الكتالوج</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              يديره المصنع من بوابة الموردين.
            </p>
            {(
              [
                ["الخامات", factory.catalog.materials],
                ["الأرضيات", factory.catalog.floorOptions],
                ["أنواع الأبواب", factory.catalog.doorStyles],
              ] as const
            ).map(([label, entries]) => (
              <div key={label} className="space-y-1">
                <p className="text-sm font-medium">
                  {label} ({entries.length})
                </p>
                {entries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">لا توجد بيانات بعد.</p>
                ) : (
                  <ul className="space-y-1">
                    {entries.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-center gap-2 text-sm text-muted-foreground"
                      >
                        <span>{entry.name}</span>
                        {entry.kind && (
                          <span className="text-xs uppercase">{entry.kind}</span>
                        )}
                        {!entry.isActive && (
                          <Badge variant="secondary" className="text-xs">
                            غير نشط
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>التسعير</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!factory.pricing ? (
              <p className="text-sm text-muted-foreground">
                لا توجد بيانات تسعير — لا يمكن لهذا المصنع تقديم عرض بعد.
              </p>
            ) : (
              <>
                {!factory.pricing.isActive && (
                  <Badge variant="secondary">غير نشط</Badge>
                )}
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <dt className="text-muted-foreground">السعر الأساسي</dt>
                  <dd>{money(factory.pricing.basePrice)}</dd>
                  <dt className="text-muted-foreground">لكل م³</dt>
                  <dd>{money(factory.pricing.pricePerCubicMeter)}</dd>
                  <dt className="text-muted-foreground">لكل باب إضافي</dt>
                  <dd>{money(factory.pricing.pricePerExtraDoor)}</dd>
                  <dt className="text-muted-foreground">مدة التنفيذ</dt>
                  <dd>{factory.pricing.leadTimeDays} أيام</dd>
                  <dt className="text-muted-foreground">العملة</dt>
                  <dd>{arabicLabel(factory.pricing.currency)}</dd>
                </dl>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>آخر طلبات الكبائن ({factory.counts.orders})</CardTitle>
        </CardHeader>
        <CardContent>
          {factory.recentOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">لا توجد طلبات كبائن بعد.</p>
          ) : (
            <div className="space-y-2">
              {factory.recentOrders.map((order) => (
                <Link
                  key={order.id}
                  href={`/dashboard/cabin-orders/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded border p-3 text-sm hover:bg-muted/50"
                >
                  <span className="font-medium">
                    {order.orderNumber || order.id.slice(0, 8)}
                  </span>
                  <Badge variant="outline">{arabicLabel(order.status)}</Badge>
                  <span>{money(order.totalPrice)}</span>
                  <span className="text-muted-foreground">
                    {new Date(order.createdAt).toLocaleDateString("ar-EG")}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-destructive">إجراءات حساسة</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            لا يمكن حذف مصنع مرتبط بطلبات أو تصميمات محفوظة؛ يمكنك إلغاء تفعيله.
          </p>
          <Button variant="destructive" onClick={remove} disabled={deleting}>
            {deleting ? (
              <Loader2 className="h-4 w-4 me-2 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4 me-2" />
            )}
            حذف المصنع
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
