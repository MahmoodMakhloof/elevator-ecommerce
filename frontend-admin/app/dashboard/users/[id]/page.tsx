"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { User, UserRole } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, ArrowLeft, CheckCircle2, XCircle, Save } from "lucide-react";
import { toast } from "react-hot-toast";

export default function UserDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isActive, setIsActive] = useState<boolean>(false);
  const [role, setRole] = useState<UserRole>("CUSTOMER");

  useEffect(() => {
    if (id) {
      loadUser();
    }
  }, [id]);

  const loadUser = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getUser(id);
      setUser(data);
      setIsActive(data.isActive ?? true);
      setRole(data.role);
    } catch (error) {
      console.error("Error loading user:", error);
      toast.error("تعذر تحميل تفاصيل المستخدم");
      router.push("/dashboard/users");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateUser = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await apiClient.updateUser(user.id, {
        isActive,
        role,
      });
      toast.success("تم تحديث المستخدم بنجاح");
      loadUser();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "تعذر تحديث المستخدم";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = () => {
    setIsActive(!isActive);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">المستخدم غير موجود</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/users">العودة إلى المستخدمين</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/users">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {user.name}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            تفاصيل المستخدم
          </p>
        </div>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>بيانات المستخدم</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-sm text-muted-foreground">الاسم</p>
            <p className="font-medium">{user.name}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">البريد الإلكتروني</p>
            <p className="font-medium">{user.email}</p>
          </div>
          {user.phone && (
            <div>
              <p className="text-sm text-muted-foreground">الهاتف</p>
              <p className="font-medium">{user.phone}</p>
            </div>
          )}
          <div>
            <p className="text-sm text-muted-foreground mb-2">الدور</p>
            <Select value={role} onValueChange={(value) => setRole(value as UserRole)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ADMIN">مسؤول النظام</SelectItem>
                <SelectItem value="TRADER">تاجر</SelectItem>
                <SelectItem value="CUSTOMER">عميل</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-sm text-muted-foreground mb-2">الحالة</p>
            <div className="flex items-center gap-3">
              <Button
                variant={isActive ? "default" : "outline"}
                size="sm"
                onClick={handleToggleActive}
                className="flex items-center gap-2"
              >
                {isActive ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    نشط
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4" />
                    غير نشط
                  </>
                )}
              </Button>
              <Badge variant={isActive ? "default" : "secondary"}>
                {isActive ? "نشط" : "غير نشط"}
              </Badge>
            </div>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">تاريخ الإنشاء</p>
            <p className="font-medium">{new Date(user.createdAt).toLocaleString("ar-EG")}</p>
          </div>
          {(isActive !== (user.isActive ?? true) || role !== user.role) && (
            <div className="pt-4 border-t">
              <Button
                onClick={handleUpdateUser}
                disabled={saving}
                className="w-full"
              >
                {saving ? (
                  <>
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                    جارٍ الحفظ...
                  </>
                ) : (
                  <>
                    <Save className="me-2 h-4 w-4" />
                    حفظ التغييرات
                  </>
                )}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

