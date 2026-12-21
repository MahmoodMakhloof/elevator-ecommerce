"use client";

import { arabicLabel, arabicName } from "@/lib/i18n";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { TraderProfile } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Loader2,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Edit,
  Trash2,
  Package,
  ShoppingCart,
} from "lucide-react";
import { toast } from "react-hot-toast";
import Image from "next/image";
import { ActAsButton } from "@/components/market/ActAsButton";
import { TraderMarketSection } from "@/components/market/trader-market-section";
import { TraderReportSection } from "@/components/market/trader-report-section";
import { BusinessTeamSection } from "@/components/business/business-team-section";
import { LoadingState } from "@/components/admin/loading-state";

export default function TraderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [trader, setTrader] = useState<TraderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit form state
  const [editForm, setEditForm] = useState({
    companyName: "",
    description: "",
    descriptionAr: "",
    commercialRecord: "",
    taxId: "",
    address: "",
    city: "",
    governorate: "",
    phone: "",
    isVerified: false,
    isFoundingTrader: false,
    customCommissionRate: "",
    creditLimit: "",
    reliabilityScore: "",
    brandAuthorizationsText: "",
  });

  useEffect(() => {
    if (id) {
      loadTrader();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadTrader = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getTrader(id);
      setTrader(data);
      // Initialize edit form
      setEditForm({
        companyName: data.companyName || "",
        description: data.description || "",
        descriptionAr: data.descriptionAr || "",
        commercialRecord: data.commercialRecord || "",
        taxId: data.taxId || "",
        address: data.address || "",
        city: data.city || "",
        governorate: data.governorate || "",
        phone: data.user?.phone || "",
        isVerified: data.isVerified === true,
        isFoundingTrader: data.isFoundingTrader === true,
        customCommissionRate:
          data.customCommissionRate !== null &&
          data.customCommissionRate !== undefined
            ? String(data.customCommissionRate)
            : "",
        creditLimit:
          data.creditLimit !== null && data.creditLimit !== undefined
            ? String(data.creditLimit)
            : "",
        reliabilityScore:
          data.reliabilityScore !== null && data.reliabilityScore !== undefined
            ? String(data.reliabilityScore)
            : "",
        brandAuthorizationsText: (Array.isArray(data.brandAuthorizations)
          ? data.brandAuthorizations
          : []
        )
          .map((b: { brand: string }) => b.brand)
          .join("\n"),
      });
    } catch (error) {
      console.error("Error loading trader:", error);
      toast.error("تعذر تحميل تفاصيل التاجر");
      router.push("/dashboard/traders");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!trader) return;
    try {
      await apiClient.updateTrader(trader.id, {
        isActive: !(trader.isActive ?? true),
      });
      toast.success(
        `التاجر ${
          !(trader.isActive ?? true) ? "تم تفعيله" : "تم إلغاء تفعيله"
        } بنجاح`
      );
      loadTrader();
    } catch (error: unknown) {
      const e = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        e.response?.data?.message || e.message || "تعذر تحديث التاجر";
      toast.error(message);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trader) return;

    const customCommissionRate =
      editForm.customCommissionRate.trim() === ""
        ? null
        : parseFloat(editForm.customCommissionRate);
    if (customCommissionRate !== null && isNaN(customCommissionRate)) {
      toast.error("يجب أن تكون نسبة العمولة المخصصة رقمًا");
      return;
    }

    const creditLimit =
      editForm.creditLimit.trim() === ""
        ? null
        : parseFloat(editForm.creditLimit);
    if (creditLimit !== null && (isNaN(creditLimit) || creditLimit < 0)) {
      toast.error("يجب ألا يقل الحد الائتماني عن 0");
      return;
    }

    let reliabilityScore: number | undefined;
    if (editForm.reliabilityScore.trim() !== "") {
      reliabilityScore = parseFloat(editForm.reliabilityScore);
      if (
        isNaN(reliabilityScore) ||
        reliabilityScore < 0 ||
        reliabilityScore > 100
      ) {
        toast.error("يجب أن تكون درجة الموثوقية بين 0 و100");
        return;
      }
    }

    const existingAuthorizations = Array.isArray(trader.brandAuthorizations)
      ? trader.brandAuthorizations
      : [];
    const brandAuthorizations = editForm.brandAuthorizationsText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map(
        (brand) =>
          existingAuthorizations.find((b) => b.brand === brand) || { brand }
      );

    try {
      setSaving(true);
      await apiClient.updateTrader(trader.id, {
        companyName: editForm.companyName,
        description: editForm.description,
        descriptionAr: editForm.descriptionAr,
        commercialRecord: editForm.commercialRecord,
        taxId: editForm.taxId,
        address: editForm.address,
        city: editForm.city,
        governorate: editForm.governorate,
        phone: editForm.phone,
        isVerified: editForm.isVerified,
        // Sent only when changed: turning it on is capped per country and grants the free period.
        ...(editForm.isFoundingTrader !== (trader.isFoundingTrader === true) ? { isFoundingTrader: editForm.isFoundingTrader } : {}),
        customCommissionRate,
        creditLimit,
        ...(reliabilityScore !== undefined ? { reliabilityScore } : {}),
        brandAuthorizations,
      });
      toast.success("تم تحديث التاجر بنجاح");
      setEditOpen(false);
      loadTrader();
    } catch (error: unknown) {
      const e = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        e.response?.data?.message || e.message || "تعذر تحديث التاجر";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!trader) return;

    try {
      setDeleting(true);
      await apiClient.deleteTrader(trader.id);
      toast.success("تم حذف التاجر بنجاح");
      router.push("/dashboard/traders");
    } catch (error: unknown) {
      const e = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        e.response?.data?.message || e.message || "تعذر حذف التاجر";
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <LoadingState variant="detail" />
    );
  }

  if (!trader) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">التاجر غير موجود</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/traders">العودة إلى التجار</Link>
        </Button>
      </div>
    );
  }

  const logoUrl = trader.logo || null;
  const listingsCount = trader._count?.supplierListings || 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/traders">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {trader.companyName}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            تفاصيل التاجر
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {trader.userId && trader.isActive !== false ? (
            <>
              <ActAsButton input={{ userId: trader.userId, app: "trader" }} label="افتح بوابته باسمه" size="default" />
              <ActAsButton input={{ userId: trader.userId, app: "client" }} label="افتح الموقع باسمه" size="default" />
            </>
          ) : null}
          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <Edit className="me-2 h-4 w-4" />
                تعديل
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>تعديل التاجر</DialogTitle>
                <DialogDescription>
                  تحديث بيانات التاجر والشركة
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleEdit} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="companyName">اسم الشركة *</Label>
                    <Input
                      id="companyName"
                      value={editForm.companyName}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          companyName: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">الهاتف</Label>
                    <Input
                      id="phone"
                      value={editForm.phone}
                      onChange={(e) =>
                        setEditForm({ ...editForm, phone: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">الوصف (بالإنجليزية)</Label>
                  <Textarea
                    id="description"
                    value={editForm.description}
                    onChange={(e) =>
                      setEditForm({ ...editForm, description: e.target.value })
                    }
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="descriptionAr">الوصف (بالعربية)</Label>
                  <Textarea
                    id="descriptionAr"
                    value={editForm.descriptionAr}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        descriptionAr: e.target.value,
                      })
                    }
                    rows={3}
                    dir="rtl"
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="city">المدينة</Label>
                    <Input
                      id="city"
                      value={editForm.city}
                      onChange={(e) =>
                        setEditForm({ ...editForm, city: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="governorate">المحافظة</Label>
                    <Input
                      id="governorate"
                      value={editForm.governorate}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          governorate: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address">العنوان</Label>
                  <Input
                    id="address"
                    value={editForm.address}
                    onChange={(e) =>
                      setEditForm({ ...editForm, address: e.target.value })
                    }
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="commercialRecord">السجل التجاري</Label>
                    <Input
                      id="commercialRecord"
                      value={editForm.commercialRecord}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          commercialRecord: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="taxId">الرقم الضريبي</Label>
                    <Input
                      id="taxId"
                      value={editForm.taxId}
                      onChange={(e) =>
                        setEditForm({ ...editForm, taxId: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="border-t pt-4 space-y-4">
                  <p className="text-sm font-semibold">
                    الثقة والشؤون المالية
                  </p>

                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="isVerified"
                      checked={editForm.isVerified}
                      onCheckedChange={(checked) =>
                        setEditForm({
                          ...editForm,
                          isVerified: checked === true,
                        })
                      }
                    />
                    <Label htmlFor="isVerified" className="cursor-pointer">
                      تاجر موثّق
                    </Label>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="isFoundingTrader"
                        checked={editForm.isFoundingTrader}
                        onCheckedChange={(checked) =>
                          setEditForm({
                            ...editForm,
                            isFoundingTrader: checked === true,
                          })
                        }
                      />
                      <Label htmlFor="isFoundingTrader" className="cursor-pointer">
                        تاجر مؤسس
                      </Label>
                    </div>
                    <p className="text-xs text-muted-foreground ps-6">
                      يصله الطلب الجديد قبل غيره، ويأخذ اشتراكًا مجانيًا (المدة والحد الأقصى لكل دولة من صفحة «التجار المؤسسون»)، وتظهر شارة «تاجر مؤسس» لعملائه.
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="creditLimit">الحد الائتماني (ج.م)</Label>
                      <Input
                        id="creditLimit"
                        type="number"
                        step="1"
                        min="0"
                        value={editForm.creditLimit}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            creditLimit: e.target.value,
                          })
                        }
                        placeholder="افتراضي"
                      />
                      <p className="text-xs text-muted-foreground">
                        فارغ = الإعداد العام، 0 = بدون حد
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="customCommissionRate">
                        العمولة المخصصة (%)
                      </Label>
                      <Input
                        id="customCommissionRate"
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={editForm.customCommissionRate}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            customCommissionRate: e.target.value,
                          })
                        }
                        placeholder="افتراضي"
                      />
                      <p className="text-xs text-muted-foreground">
                        فارغ = نسبة العمولة العامة
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="reliabilityScore">
                        درجة الموثوقية
                      </Label>
                      <Input
                        id="reliabilityScore"
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={editForm.reliabilityScore}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            reliabilityScore: e.target.value,
                          })
                        }
                        placeholder="0-100"
                      />
                      <p className="text-xs text-muted-foreground">
                        من 0 إلى 100؛ الدرجات المنخفضة تُستبعد من الإسناد التلقائي
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="brandAuthorizations">
                      تفويضات العلامات التجارية
                    </Label>
                    <Textarea
                      id="brandAuthorizations"
                      value={editForm.brandAuthorizationsText}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          brandAuthorizationsText: e.target.value,
                        })
                      }
                      rows={3}
                      placeholder={"Mitsubishi\nKone\nOtis"}
                    />
                    <p className="text-xs text-muted-foreground">
                      علامة تجارية واحدة في كل سطر؛ التاجر مخوّل ببيع هذه العلامات
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditOpen(false)}
                  >
                    إلغاء
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? (
                      <>
                        <Loader2 className="me-2 h-4 w-4 animate-spin" />
                        جارٍ الحفظ...
                      </>
                    ) : (
                      "حفظ التغييرات"
                    )}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive">
                <Trash2 className="me-2 h-4 w-4" />
                حذف
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>هل أنت متأكد تمامًا؟</AlertDialogTitle>
                <AlertDialogDescription>
                  لا يمكن التراجع عن هذا الإجراء. سيُحذف حساب التاجر وجميع بياناته المرتبطة نهائيًا من الخادم.
                  {listingsCount > 0 && (
                    <span className="block mt-3 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                      <span className="font-semibold text-destructive block mb-1">
                        سيؤدي هذا أيضًا إلى حذف:
                      </span>
                      <ul className="text-sm space-y-1 ms-4 list-disc">
                        <li>
                          {listingsCount} عروض المورد

                        </li>
                        <li>جميع المراجعات والتقييمات المرتبطة</li>
                        <li>ملف التاجر وحساب المستخدم</li>
                      </ul>
                    </span>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>إلغاء</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDelete}
                  disabled={deleting}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="me-2 h-4 w-4 animate-spin" />
                      جارٍ الحذف...
                    </>
                  ) : (
                    "حذف التاجر"
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              العروض
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{listingsCount}</p>
            <p className="text-sm text-muted-foreground">إجمالي العروض</p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" />
              المراجعات
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{trader._count?.reviews || 0}</p>
            <p className="text-sm text-muted-foreground">إجمالي المراجعات</p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>الحالة</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge
              variant={trader.isActive !== false ? "default" : "secondary"}
              className="text-sm"
            >
              {trader.isActive !== false ? "نشط" : "غير نشط"}
            </Badge>
            {trader.isVerified && (
              <Badge variant="outline" className="bg-success-soft ms-2">
                موثّق
              </Badge>
            )}
            {trader.isFoundingTrader && (
              <Badge variant="outline" className="bg-warning-soft ms-2">
                تاجر مؤسس
              </Badge>
            )}
            {(trader as { lightAt?: string | null }).lightAt && (
              <Badge variant="outline" className="bg-info-soft ms-2">
                {(trader as { lightClaimedAt?: string | null }).lightClaimedAt ? "خفيف سابقًا (سجّل بالتطبيق)" : "تاجر خفيف · واتساب فقط"}
              </Badge>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>بيانات الشركة</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {logoUrl && (
              <div className="relative h-32 w-32 rounded-lg overflow-hidden border-2 border-primary/20 bg-muted">
                {logoUrl.startsWith("http") || logoUrl.startsWith("/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={trader.companyName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Image
                    src={logoUrl}
                    alt={trader.companyName}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                )}
              </div>
            )}
            <div>
              <p className="text-sm text-muted-foreground">اسم الشركة</p>
              <p className="font-medium">{trader.companyName}</p>
            </div>
            {trader.description && (
              <div>
                <p className="text-sm text-muted-foreground">الوصف</p>
                <p className="font-medium">{trader.description}</p>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Badge
                variant={trader.isActive !== false ? "default" : "secondary"}
              >
                {trader.isActive !== false ? "نشط" : "غير نشط"}
              </Badge>
              {trader.isVerified && (
                <Badge variant="outline" className="bg-success-soft">
                  موثّق
                </Badge>
              )}
            </div>
            {trader.descriptionAr && (
              <div>
                <p className="text-sm text-muted-foreground">
                  الوصف (بالعربية)
                </p>
                <p className="font-medium" dir="rtl">
                  {trader.descriptionAr}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>بيانات التواصل</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">اسم المالك</p>
              <p className="font-medium">{trader.user?.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">البريد الإلكتروني</p>
              <p className="font-medium">{trader.user?.email}</p>
            </div>
            {trader.user?.phone && (
              <div>
                <p className="text-sm text-muted-foreground">الهاتف</p>
                <p className="font-medium">{trader.user.phone}</p>
              </div>
            )}
            {trader.address && (
              <div>
                <p className="text-sm text-muted-foreground">العنوان</p>
                <p className="font-medium">{trader.address}</p>
              </div>
            )}
            {(trader.city || trader.governorate) && (
              <div>
                <p className="text-sm text-muted-foreground">الموقع</p>
                <p className="font-medium">
                  {trader.city}
                  {trader.city && trader.governorate && ", "}
                  {trader.governorate}
                </p>
              </div>
            )}
            {trader.commercialRecord && (
              <div>
                <p className="text-sm text-muted-foreground">
                  السجل التجاري
                </p>
                <p className="font-medium">{trader.commercialRecord}</p>
              </div>
            )}
            {trader.taxId && (
              <div>
                <p className="text-sm text-muted-foreground">الرقم الضريبي</p>
                <p className="font-medium">{trader.taxId}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Supplier Listings */}
      {trader.supplierListings && trader.supplierListings.length > 0 && (
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>
              عروض المورد ({trader.supplierListings.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {trader.supplierListings.map((listing: any) => (
                <div
                  key={listing.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"
                >
                  <div className="flex-1">
                    <p className="font-medium">{listing.item?.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {arabicName(listing.item?.category)} • السعر:{" "}
                      {listing.supplierPrice?.toLocaleString("ar-EG-u-nu-latn")} ج.م
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        listing.status === "ACTIVE" ? "default" : "secondary"
                      }
                    >
                      {arabicLabel(listing.status)}
                    </Badge>
                    {listing.stock !== null && (
                      <span className="text-sm text-muted-foreground">
                        المخزون: {listing.stock}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>الإجراءات</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={handleToggleStatus}>
              {trader.isActive !== false ? (
                <>
                  <XCircle className="me-2 h-4 w-4" />
                  إلغاء تفعيل التاجر
                </>
              ) : (
                <>
                  <CheckCircle2 className="me-2 h-4 w-4" />
                  تفعيل التاجر
                </>
              )}
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/dashboard/items?traderId=${trader.id}`}>
                عرض جميع الأصناف
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <BusinessTeamSection businessId={trader.id} />

      <TraderMarketSection traderId={trader.id} />

      <TraderReportSection traderId={trader.id} />
    </div>
  );
}
