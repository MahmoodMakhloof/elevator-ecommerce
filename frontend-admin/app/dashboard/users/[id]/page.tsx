"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Loader2, Save, ShieldCheck, User as UserIcon, UserX } from "lucide-react";
import { toast } from "react-hot-toast";

import { User, UserRole } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText, arabicLabel } from "@/lib/i18n";
import { accountStatus } from "@/lib/accounts";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DateText,
  EmptyState,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  PageHeader,
  Section,
  SegmentedControl,
  StatusBadge,
} from "@/components/admin";

/** Roles this page can set (unchanged). Other roles (e.g. cabin manufacturer) show but cannot be picked. */
const SETTABLE_ROLES: UserRole[] = ["ADMIN", "TRADER", "CUSTOMER"];
const ROLE_LABELS: Record<string, string> = {
  ADMIN: "مسؤول النظام",
  TRADER: "تاجر",
  CUSTOMER: "عميل",
};

const BACK = { backHref: "/dashboard/users", backLabel: "المستخدمون" } as const;

export default function UserDetailsPage() {
  const params = useParams();
  const id = params.id as string;

  const { data: user, error, loading, reload } = useAsync(
    async () => (id ? ((await apiClient.getUser(id)) as User | null) : null),
    [id],
  );

  const [saving, setSaving] = useState(false);
  const [isActive, setIsActive] = useState<boolean>(false);
  const [role, setRole] = useState<UserRole>("CUSTOMER");

  // Every (re)load resets the editable fields to the saved values.
  useEffect(() => {
    if (!user) return;
    setIsActive(user.isActive ?? true);
    setRole(user.role);
  }, [user]);

  const handleUpdateUser = async () => {
    if (!user || saving) return;
    setSaving(true);
    try {
      await apiClient.updateUser(user.id, { isActive, role });
      toast.success("تم تحديث المستخدم بنجاح");
      await reload();
    } catch (e) {
      toast.error(`تعذّر تحديث المستخدم: ${apiErrorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !user) {
    return (
      <div>
        <PageHeader title="تفاصيل المستخدم" {...BACK} />
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (error && !user) {
    return (
      <div>
        <PageHeader title="تفاصيل المستخدم" {...BACK} />
        <ErrorState error={error} title="تعذّر تحميل تفاصيل المستخدم" onRetry={reload} />
      </div>
    );
  }

  if (!user) {
    return (
      <div>
        <PageHeader title="تفاصيل المستخدم" {...BACK} />
        <EmptyState
          icon={<UserX />}
          title="المستخدم غير موجود"
          description="ربما حُذف الحساب أو أن الرابط غير صحيح."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard/users">العودة إلى المستخدمين</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const dirty = isActive !== (user.isActive ?? true) || role !== user.role;

  return (
    <div>
      <PageHeader
        title={user.name}
        description="تفاصيل المستخدم"
        meta={<StatusBadge status={accountStatus(user.isActive ?? true)} />}
        {...BACK}
      />

      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Section title="بيانات المستخدم" icon={<UserIcon />}>
          <InfoList>
            <InfoRow label="الاسم" value={user.name} />
            <InfoRow label="البريد الإلكتروني" value={user.email} ltr copyable />
            {user.phone ? <InfoRow label="الهاتف" value={user.phone} ltr copyable /> : null}
            <InfoRow label="تاريخ الإنشاء" value={<DateText value={user.createdAt} withTime />} />
          </InfoList>
        </Section>

        <Section title="الدور والحالة" icon={<ShieldCheck />}>
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="user-role">الدور</Label>
              <Select value={role} onValueChange={(value) => setRole(value as UserRole)}>
                <SelectTrigger id="user-role" className="w-full sm:w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {!SETTABLE_ROLES.includes(role) ? (
                    <SelectItem value={role} disabled>
                      {arabicLabel(role)}
                    </SelectItem>
                  ) : null}
                  {SETTABLE_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground" id="user-status-label">
                الحالة
              </span>
              <SegmentedControl
                value={isActive ? "active" : "inactive"}
                onChange={(v) => setIsActive(v === "active")}
                ariaLabel="حالة الحساب"
                options={[
                  { value: "active", label: "نشط" },
                  { value: "inactive", label: "غير نشط" },
                ]}
              />
            </div>

            {dirty ? (
              <div className="border-t border-border pt-4">
                <Button onClick={() => void handleUpdateUser()} disabled={saving} className="w-full">
                  {saving ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden="true" />
                      جارٍ الحفظ…
                    </>
                  ) : (
                    <>
                      <Save aria-hidden="true" />
                      حفظ التغييرات
                    </>
                  )}
                </Button>
              </div>
            ) : null}
          </div>
        </Section>
      </div>
    </div>
  );
}
