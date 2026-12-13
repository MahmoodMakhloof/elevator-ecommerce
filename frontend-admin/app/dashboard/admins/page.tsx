"use client";

import { useEffect, useState } from "react";
import { Loader2, ShieldCheck, ShieldX, UserPlus, Users } from "lucide-react";
import { toast } from "react-hot-toast";

import { AdminAccount, apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { ADMIN_STATUS_LABELS, ADMIN_STATUS_TONES, accountStatus } from "@/lib/accounts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

/** Matches the MinLength(12) on the API's CreateAdminDto. */
const MIN_PASSWORD_LENGTH = 12;

const emptyForm = { name: "", email: "", phone: "", password: "", confirm: "" };

const TITLE = "حسابات المسؤولين";
const DESCRIPTION = "إنشاء حسابات المسؤولين وتعطيلها. تعطيل الحساب ينهي جلساته فورًا.";

const errorMessage = (error: unknown, fallback: string): string => `${fallback}: ${apiErrorText(error)}`;

export default function AdminsPage() {
  const { isSuperAdmin, user } = useAuthStore();
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    if (isSuperAdmin()) void loadAdmins();
    else setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAdmins = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setAdmins(await apiClient.listAdmins());
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  };

  // Superadmin only: the API refuses everyone else, and the page says so instead of loading.
  if (!isSuperAdmin()) {
    return (
      <div>
        <PageHeader title={TITLE} />
        <div className="flex max-w-2xl items-start gap-3 rounded-md border border-destructive/40 bg-destructive-soft p-6">
          <ShieldX className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <div>
            <p className="font-semibold text-foreground">هذه الصفحة مخصّصة للمدير العام فقط.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              إدارة حسابات المسؤولين متاحة للمدير العام وحده، وصلاحيته تُمنَح من خادم النظام مباشرة.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleCreate = async () => {
    if (saving) return;
    const name = form.name.trim();
    const email = form.email.trim();

    if (!name) return toast.error("الاسم مطلوب");
    if (!email) return toast.error("البريد الإلكتروني مطلوب");
    if (form.password.length < MIN_PASSWORD_LENGTH) {
      return toast.error(`كلمة المرور يجب ألا تقل عن ${formatNumber(MIN_PASSWORD_LENGTH)} حرفًا`);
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

  /** Same confirmation as before (disable logs the account out at once); disabling is destructive. */
  const requestToggle = async (admin: AdminAccount) => {
    const { confirmed } = await confirm({
      title: admin.isActive ? "تعطيل الحساب؟" : "تفعيل الحساب؟",
      description: admin.isActive
        ? `سيتم تسجيل خروج ${admin.email} فورًا ولن يستطيع الدخول مجددًا حتى تُعيد تفعيل الحساب.`
        : `سيستعيد ${admin.email} إمكانية الدخول، وسيحتاج إلى تسجيل الدخول من جديد.`,
      confirmLabel: "تأكيد",
      tone: admin.isActive ? "destructive" : "default",
    });
    if (!confirmed) return;
    await handleToggleStatus(admin);
  };

  /** Lost authenticator: another superadmin clears this admin's two-factor (audited, ends their sessions). */
  const requestResetTotp = async (admin: AdminAccount) => {
    const { confirmed } = await confirm({
      title: "إعادة ضبط التحقق بخطوتين؟",
      description: `سيُلغى التحقق بخطوتين لحساب ${admin.email} وتنتهي جلساته فورًا، وسيُسجَّل الإجراء في سجل النشاط. عليه تفعيله من جديد بعد الدخول.`,
      confirmLabel: "إعادة الضبط",
      tone: "destructive",
    });
    if (!confirmed) return;
    setUpdatingId(admin.id);
    try {
      await apiClient.resetAdminTotp(admin.id);
      setAdmins((current) => current.map((a) => (a.id === admin.id ? { ...a, totpEnabledAt: null } : a)));
      toast.success("تمت إعادة ضبط التحقق بخطوتين");
    } catch (error) {
      toast.error(errorMessage(error, "تعذّرت إعادة الضبط"));
    } finally {
      setUpdatingId(null);
    }
  };

  const totpBadge = (admin: AdminAccount) =>
    admin.totpEnabledAt ? (
      <StatusBadge status="ACTIVE" label="مفعّل" />
    ) : (
      <StatusBadge status="NONE" label="غير مفعّل" tone="neutral" />
    );

  const statusAction = (admin: AdminAccount) => {
    const isSelf = admin.id === user?.id;
    return (
      <div className="flex flex-wrap items-center gap-2">
        {admin.totpEnabledAt && !isSelf ? (
          <Button
            size="sm"
            variant="outline"
            disabled={updatingId === admin.id}
            onClick={() => void requestResetTotp(admin)}
          >
            إعادة ضبط التحقق
          </Button>
        ) : null}
        {toggleButton(admin, isSelf)}
      </div>
    );
  };

  const toggleButton = (admin: AdminAccount, isSelf: boolean) => {
    return (
      <Button
        size="sm"
        variant={admin.isActive ? "destructive" : "outline"}
        disabled={isSelf || updatingId === admin.id}
        title={isSelf ? "لا يمكنك تعطيل حسابك" : undefined}
        onClick={() => void requestToggle(admin)}
      >
        {updatingId === admin.id ? (
          <Loader2 className="animate-spin" aria-label="جارٍ التحديث" />
        ) : admin.isActive ? (
          "تعطيل"
        ) : (
          "تفعيل"
        )}
      </Button>
    );
  };

  const statusBadge = (admin: AdminAccount) => {
    const status = accountStatus(admin.isActive);
    return <StatusBadge status={status} label={ADMIN_STATUS_LABELS[status]} tone={ADMIN_STATUS_TONES[status]} />;
  };

  return (
    <div>
      <PageHeader
        title={TITLE}
        description={DESCRIPTION}
        actions={
          <Button variant="electric" onClick={() => setCreateOpen(true)}>
            <UserPlus aria-hidden="true" />
            إضافة مسؤول
          </Button>
        }
      />

      {loading ? (
        <LoadingState variant="table" count={3} />
      ) : loadError ? (
        <ErrorState error={loadError} title="تعذّر تحميل قائمة المسؤولين" onRetry={() => void loadAdmins()} />
      ) : (
        <>
          {admins.length > 0 ? (
            <p className="mb-3 text-sm text-muted-foreground">
              <span className="numeric">{formatNumber(admins.length)}</span> حساب
            </p>
          ) : null}
          <ResponsiveTable
            data={admins}
            getRowKey={(a) => a.id}
            empty={<EmptyState icon={<Users />} title="لا توجد حسابات بعد" description="أضف مسؤولًا ليظهر هنا." />}
            renderMobileCard={(admin) => (
              <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-semibold text-foreground">
                      {admin.name}
                      {admin.id === user?.id ? (
                        <span className="ms-2 text-xs font-normal text-muted-foreground">(أنت)</span>
                      ) : null}
                    </span>
                    <bdi dir="ltr" className="truncate text-start text-sm text-muted-foreground">
                      {admin.email}
                    </bdi>
                  </div>
                  {statusBadge(admin)}
                </div>
                <dl className="grid grid-cols-1 gap-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">الهاتف</dt>
                    <dd className="text-foreground">{admin.phone ? <bdi dir="ltr">{admin.phone}</bdi> : "—"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">الصلاحية</dt>
                    <dd>{roleBadge(admin)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">التحقق بخطوتين</dt>
                    <dd>{totpBadge(admin)}</dd>
                  </div>
                </dl>
                <div className="flex justify-end border-t border-border pt-3">{statusAction(admin)}</div>
              </div>
            )}
            columns={[
              {
                key: "name",
                header: "الاسم",
                cell: (admin) => (
                  <span className="font-medium text-foreground">
                    {admin.name}
                    {admin.id === user?.id ? (
                      <span className="ms-2 text-xs font-normal text-muted-foreground">(أنت)</span>
                    ) : null}
                  </span>
                ),
                mobile: "title",
              },
              {
                key: "email",
                header: "البريد الإلكتروني",
                cell: (admin) => <bdi dir="ltr">{admin.email}</bdi>,
                mobile: "subtitle",
              },
              {
                key: "phone",
                header: "الهاتف",
                cell: (admin) => (admin.phone ? <bdi dir="ltr">{admin.phone}</bdi> : "—"),
              },
              { key: "role", header: "الصلاحية", cell: roleBadge },
              { key: "totp", header: "التحقق بخطوتين", cell: totpBadge },
              { key: "status", header: "الحالة", cell: statusBadge, mobile: "badge" },
              { key: "actions", header: "الإجراءات", cell: statusAction, mobile: "hidden" },
            ]}
          />
        </>
      )}

      <div className="mt-6 flex items-start gap-3 rounded-md border border-border bg-surface p-4 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          صلاحية «المدير العام» لا تُمنَح من هذه الصفحة — تُمنَح من خادم النظام وحده، حتى لا يستطيع حساب
          مخترَق ترقية نفسه. وحذف حساب المسؤول نهائيًا يتم من «منطقة الخطر».
        </p>
      </div>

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
                dir="ltr"
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                <span className="numeric">{formatNumber(MIN_PASSWORD_LENGTH)}</span> حرفًا على الأقل — الحساب يرى كل
                الطلبات والأسعار والمستحقات.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-confirm">تأكيد كلمة المرور</Label>
              <Input
                id="admin-confirm"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                value={form.confirm}
                onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              إلغاء
            </Button>
            <Button onClick={() => void handleCreate()} disabled={saving}>
              {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              إنشاء الحساب
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </div>
  );
}

function roleBadge(admin: AdminAccount) {
  return admin.isSuperAdmin ? (
    <Badge variant="primary" className="gap-1">
      <ShieldCheck className="size-3" aria-hidden="true" />
      مدير عام
    </Badge>
  ) : (
    <Badge variant="neutral">مسؤول</Badge>
  );
}
