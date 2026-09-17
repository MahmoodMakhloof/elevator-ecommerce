"use client";

import Link from "next/link";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { LogOut, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

export function Header() {
  const { user, logout } = useAuthStore();
  const { t } = useI18n();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully');
    router.push('/login');
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between px-4">
        <Link href="/dashboard" aria-label="Montra" className="flex items-center">
          <MontraLogo descriptor={t.nav.dashboard} />
        </Link>

        <div className="flex items-center gap-4">
          <LanguageSwitcher />
          
          {user && (
            <div className="flex items-center gap-3">
              <div className="hidden md:flex flex-col items-end">
                <span className="text-sm font-medium">{user.name}</span>
                <span className="text-xs text-muted-foreground">{user.email}</span>
              </div>
              
              <Button
                variant="ghost"
                size="icon"
                onClick={handleLogout}
                title={t.nav.logout}
              >
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
