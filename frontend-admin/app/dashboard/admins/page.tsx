"use client";

import { useEffect, useState } from "react";
import { AdminAccount, apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
} from "@/components/ui/alert-dialog";
import { Loader2, ShieldCheck, ShieldX, UserPlus, Users } from "lucide-react";
import { toast } from "react-hot-toast";

/** Matches the MinLength(12) on the API's CreateAdminDto. */
const MIN_PASSWORD_LENGTH = 12;

const emptyForm = { name: "", email: "", phone: "", password: "", confirm: "" };

const errorMessage = (error: any, fallback: string): string => {
  const message = error?.response?.data?.message;
  if (Array.isArray(message)) return message.join("، ");
  return typeof message === "string" ? message : fallback;
};

export default function AdminsPage() {
  const { isSuperAdmin, user } = useAuthStore();
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [pendingStatus, setPendingStatus] = useState<AdminAccount | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    if (isSuperAdmin()) void loadAdmins();
    else setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAdmins = async () => {
    setLoading(true);
    try {
      setAdmins(await apiClient.listAdmins());
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر تحميل قائمة المسؤولين"));
    } finally {
      setLoading(false);
    }
  };

  if (!isSuperAdmin()) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <Card className="border-destructive/40">
          <CardContent className="flex items-start gap-3 p-6">
            <ShieldX className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div>
              <p className="font-semibold">هذه الصفحة مخصّصة للمدير العام فقط.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                إدارة حسابات المسؤولين متاحة للمدير العام وحده، وصلاحيته تُمنَح من خادم النظام مباشرة.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleCreate = async () => {
    const name = form.name.trim();
    const email = form.email.trim();

    if (!name) return toast.error("الاسم مطلوب");
    if (!email) return toast.error("البريد الإلكتروني مطلوب");
    if (form.password.length < MIN_PASSWORD_LENGTH) {
      return toast.error(`كلمة المرور يجب ألا تقل عن ${MIN_PASSWORD_LENGTH} حرفًا`);
    }
    if (form.password !== form.confirm) return toast.error("كلمتا المرور غير متطابقتين");

    setSaving(true);
    try {
      const created = await apiClient.createAdmin({
        name,
        email,
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      setAdmins((current) => [...current, created]);
      setForm(emptyForm);
      setCreateOpen(false);
      toast.success(`تم إنشاء حساب ${created.email}`);
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر إنشاء الحساب"));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (admin: AdminAccount) => {
    setPendingStatus(null);
    setUpdatingId(admin.id);
    try {
      const updated = await apiClient.setAdminStatus(admin.id, !admin.isActive);
      setAdmins((current) => current.map((a) => (a.id === updated.id ? updated : a)));
      toast.success(updated.isActive ? "تم تفعيل الحساب" : "تم تعطيل الحساب وإنهاء جلساته");
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر تغيير حالة الحساب"));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Users className="h-6 w-6" />
            حسابات المسؤولين
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            إنشاء حسابات المسؤولين وتعطيلها. تعطيل الحساب ينهي جلساته فورًا.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <UserPlus className="ms-2 h-4 w-4" />
          إضافة مسؤول
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {loading ? "جارٍ التحميل…" : `${admins.length} حساب`}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : admins.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">لا توجد حسابات بعد.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الاسم</TableHead>
                  <TableHead className="text-right">البريد الإلكتروني</TableHead>
                  <TableHead className="text-right">الهاتف</TableHead>
                  <TableHead className="text-right">الصلاحية</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">إجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {admins.map((admin) => {
                  const isSelf = admin.id === user?.id;
                  return (
                    <TableRow key={admin.id}>
                      <TableCell className="font-medium">
                        {admin.name}
                        {isSelf && (
                          <span className="ms-2 text-xs text-muted-foreground">(أنت)</span>
                        )}
                      </TableCell>
                      <TableCell dir="ltr" className="text-right">
                        {admin.email}
                      </TableCell>
                      <TableCell dir="ltr" className="text-right">
                        {admin.phone || "—"}
                      </TableCell>
                      <TableCell>
                        {admin.isSuperAdmin ? (
                          <Badge className="gap-1">
                            <ShieldCheck className="h-3 w-3" />
                            مدير عام
                          </Badge>
                        ) : (
                          <Badge variant="secondary">مسؤول</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={admin.isActive ? "default" : "destructive"}>
                          {admin.isActive ? "نشط" : "معطّل"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant={admin.isActive ? "destructive" : "outline"}
                          disabled={isSelf || updatingId === admin.id}
                          title={isSelf ? "لا يمكنك تعطيل حسابك" : undefined}
                          onClick={() => setPendingStatus(admin)}
                        >
                          {updatingId === admin.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : admin.isActive ? (
                            "تعطيل"
                          ) : (
                            "تفعيل"
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="border-muted">
        <CardContent className="flex items-start gap-3 p-4 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            صلاحية «المدير العام» لا تُمنَح من هذه الصفحة — تُمنَح من خادم النظام وحده، حتى لا
            يستطيع حساب مخترَق ترقية نفسه. وحذف حساب المسؤول نهائيًا يتم من «منطقة الخطر».
          </p>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إضافة مسؤول</DialogTitle>
            <DialogDescription>
              يُنشأ الحساب بصلاحية «مسؤول» فقط. سلّم كلمة المرور لصاحب الحساب واطلب منه تغييرها.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-name">الاسم</Label>
              <Input
                id="admin-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="أحمد محمد"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-email">البريد الإلكتروني</Label>
              <Input
                id="admin-email"
                type="email"
                dir="ltr"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="ahmed@montralift.com"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-phone">الهاتف (اختياري)</Label>
              <Input
                id="admin-phone"
                dir="ltr"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+201234567890"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">كلمة المرور</Label>
              <Input
                id="admin-password"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {MIN_PASSWORD_LENGTH} أحرف على الأقل — الحساب يرى كل الطلبات والأسعار والمستحقات.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-confirm">تأكيد كلمة المرور</Label>
              <Input
                id="admin-confirm"
                type="password"
                value={form.confirm}
                onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              إلغاء
            </Button>
            <Button onClick={handleCreate} disabled={saving}>
              {saving && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
              إنشاء الحساب
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingStatus !== null}
        onOpenChange={(open) => !open && setPendingStatus(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingStatus?.isActive ? "تعطيل الحساب؟" : "تفعيل الحساب؟"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingStatus?.isActive
                ? `سيتم تسجيل خروج ${pendingStatus?.email} فورًا ولن يستطيع الدخول مجددًا حتى تُعيد تفعيل الحساب.`
                : `سيستعيد ${pendingStatus?.email} إمكانية الدخول، وسيحتاج إلى تسجيل الدخول من جديد.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={() => pendingStatus && handleToggleStatus(pendingStatus)}>
              تأكيد
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
