"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LogOut, Moon, ShieldCheck, Sun, UserCog } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStore } from "@/lib/store/auth.store";
import { useTheme } from "@/lib/theme/theme";

export function UserMenu() {
  const router = useRouter();
  const { user, logout, isSuperAdmin } = useAuthStore();
  const { theme, toggleTheme } = useTheme();
  const initial = (user?.name || user?.email || "م").trim().charAt(0).toUpperCase();

  const handleLogout = async () => {
    const serverEnded = logout();
    router.push("/login");
    if (!(await serverEnded)) {
      toast.error(
        "تم تسجيل خروجك من هذا الجهاز، لكن تعذر الوصول إلى الخادم لإنهاء الجلسة. قد تظل الجلسة نشطة — أعد تسجيل الخروج عند عودة الاتصال.",
      );
    }
  };

  return (
    <DropdownMenu dir="rtl">
      <DropdownMenuTrigger
        className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        aria-label="حسابي"
      >
        {initial}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="space-y-0.5">
          <p className="truncate text-sm font-semibold">{user?.name || "مسؤول"}</p>
          <p className="truncate text-xs font-normal text-muted-foreground"><bdi dir="ltr">{user?.email}</bdi></p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user?.role === "ADMIN" && (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/security"><ShieldCheck />الأمان والتحقق بخطوتين</Link>
          </DropdownMenuItem>
        )}
        {isSuperAdmin() && (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/admins"><UserCog />حسابات المسؤولين</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); toggleTheme(); }}>
          {theme === "dark" ? <Sun /> : <Moon />}
          {theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleLogout} className="text-destructive focus:text-destructive">
          <LogOut />تسجيل الخروج
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
