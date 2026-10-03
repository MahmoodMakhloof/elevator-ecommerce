"use client";

import { NotificationAlerts } from "@/components/NotificationAlerts";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/auth.store";
import { MontraLogo } from "@/components/brand/MontraLogo";
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  Boxes,
  Factory,
  FolderTree,
  LogOut,
  Menu,
  X,
  BarChart3,
  MessageSquare,
  Bell,
  Activity,
  Image,
  Settings,
  CreditCard,
  FileText,
  TrendingUp,
  BookOpen,
  Building2,
  RotateCcw,
  Warehouse,
  Wallet,
  CheckCircle,
  XCircle,
  Clock,
  Receipt,
  MapPin,
  FolderKanban,
  PackagePlus,
  ShieldAlert,
  Tag,
  ShieldCheck,
  ShieldX,
  MessageCircle,
  Wrench,
  MapPinned,
  Star,
  Building,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api/client";
import { Badge } from "@/components/ui/badge";
import { toast } from "react-hot-toast";

const navigation = [
  { name: "عربون طلبات الأصناف", href: "/dashboard/order-deposits", icon: Receipt, key: "order-deposits" },
  {
    name: "لوحة التحكم",
    href: "/dashboard",
    icon: LayoutDashboard,
    key: "overview",
  },
  {
    name: "التحليلات",
    href: "/dashboard/analytics",
    icon: BarChart3,
    key: "analytics",
  },
  { name: "التجار", href: "/dashboard/traders", icon: Users, key: "traders" },
  { name: "الأصناف", href: "/dashboard/items", icon: Package, key: "items" },
  {
    name: "طلبات إضافة الأصناف",
    href: "/dashboard/item-requests",
    icon: PackagePlus,
    key: "item-requests",
  },
  {
    name: "مراجعة الأسعار",
    href: "/dashboard/listings/pending-review",
    icon: ShieldAlert,
    key: "price-reviews",
  },
  {
    name: "المخزون",
    href: "/dashboard/stock",
    icon: Warehouse,
    key: "stock",
  },
  {
    name: "الطلبات",
    href: "/dashboard/orders",
    icon: ShoppingBag,
    key: "orders",
  },
  {
    name: "طلبات الخدمة",
    href: "/dashboard/service-requests",
    icon: Wrench,
    key: "service-requests",
  },
  {
    name: "عقود الصيانة",
    href: "/dashboard/maintenance",
    icon: Wrench,
    key: "maintenance",
  },
  {
    name: "طلبات الكبائن",
    href: "/dashboard/cabin-orders",
    icon: Boxes,
    key: "cabin-orders",
    submenu: [
      {
        name: "جميع الطلبات",
        href: "/dashboard/cabin-orders",
        icon: Boxes,
        key: "cabin-orders-all",
      },
      {
        name: "العربون",
        href: "/dashboard/cabin-orders/deposits",
        icon: Wallet,
        key: "cabin-orders-deposits",
      },
    ],
  },
  {
    name: "كتالوج الكبائن",
    href: "/dashboard/cabin-catalog",
    icon: Boxes,
    key: "cabin-catalog",
  },
  {
    name: "مصانع الكبائن",
    href: "/dashboard/cabin-manufacturers",
    icon: Factory,
    key: "cabin-manufacturers",
  },
  {
    name: "المشاريع",
    href: "/dashboard/projects",
    icon: FolderKanban,
    key: "projects",
    submenu: [
      {
        name: "جميع المشاريع",
        href: "/dashboard/projects",
        icon: FolderKanban,
        key: "projects-all",
      },
      {
        name: "مؤشرات المخاطر",
        href: "/dashboard/projects/signals",
        icon: ShieldAlert,
        key: "projects-signals",
      },
    ],
  },
  {
    name: "المرتجعات",
    href: "/dashboard/returns",
    icon: RotateCcw,
    key: "returns",
  },
  {
    name: "محافظ العملاء",
    href: "/dashboard/wallet",
    icon: Wallet,
    key: "wallet",
  },
  {
    name: "العمولات",
    href: "/dashboard/commissions",
    icon: TrendingUp,
    key: "commissions",
    submenu: [
      {
        name: "السجلات",
        href: "/dashboard/commissions",
        icon: Receipt,
        key: "commission-records",
      },
      {
        name: "الفواتير",
        href: "/dashboard/invoices",
        icon: FileText,
        key: "commission-invoices",
      },
      {
        name: "دفتر العمولات",
        href: "/dashboard/commissions/ledger",
        icon: BookOpen,
        key: "commission-ledger",
      },
      {
        name: "مستحقات الموردين",
        href: "/dashboard/commissions/supplier-payouts",
        icon: Wallet,
        key: "supplier-payouts",
      },
    ],
  },
  {
    name: "الشؤون المالية",
    href: "/dashboard/financial/traders",
    icon: CreditCard,
    key: "financial",
  },
  {
    name: "التصنيفات",
    href: "/dashboard/categories",
    icon: FolderTree,
    key: "categories",
  },
  {
    name: "العلامات التجارية",
    href: "/dashboard/brands",
    icon: Tag,
    key: "brands",
  },
  {
    name: "المناطق",
    href: "/dashboard/sections",
    icon: MapPin,
    key: "sections",
  },
  {
    name: "تغطية المحافظات",
    href: "/dashboard/service-coverage",
    icon: MapPinned,
    key: "service-coverage",
  },
  { name: "البانرات", href: "/dashboard/banners", icon: Image, key: "banners" },
  { name: "تقييمات العملاء", href: "/dashboard/reviews", icon: Star, key: "reviews" },
  { name: "مشاريع نفذناها", href: "/dashboard/completed-projects", icon: Building, key: "completed-projects" },
  { name: "المدونة", href: "/dashboard/blogs", icon: BookOpen, key: "blogs" },
  {
    name: "تصنيفات المقالات",
    href: "/dashboard/blog-categories",
    icon: FolderTree,
    key: "blog-categories",
  },
  {
    name: "قوالب قوائم المواد",
    href: "/dashboard/bom-patterns",
    icon: BarChart3,
    key: "bom-patterns",
  },
  {
    name: "تغطية قائمة المواد",
    href: "/dashboard/bom-patterns/coverage",
    icon: ShieldCheck,
    key: "bom-coverage",
  },
  { name: "المستخدمون", href: "/dashboard/users", icon: Users, key: "users" },
  {
    name: "الدعم",
    href: "/dashboard/support",
    icon: MessageSquare,
    key: "support",
  },
  {
    name: "واتساب",
    href: "/dashboard/whatsapp",
    icon: MessageCircle,
    key: "whatsapp",
  },
  {
    name: "الإشعارات",
    href: "/dashboard/notifications",
    icon: Bell,
    key: "notifications",
  },
  {
    name: "النشاط",
    href: "/dashboard/activity",
    icon: Activity,
    key: "activity",
  },
  {
    name: "حسابات المسؤولين",
    href: "/dashboard/admins",
    icon: ShieldCheck,
    key: "admins",
    superAdminOnly: true,
  },
  {
    name: "منطقة الخطر",
    href: "/dashboard/danger-zone",
    icon: ShieldX,
    key: "danger-zone",
    superAdminOnly: true,
  },
  {
    name: "الإعدادات",
    href: "/dashboard/settings",
    icon: Settings,
    key: "settings",
    submenu: [
      { name: "التواصل والسوشيال", href: "/dashboard/settings?tab=contact", icon: MessageSquare, key: "settings-contact" },
      { name: "بيانات الشركة", href: "/dashboard/settings?tab=company", icon: Building2, key: "settings-company" },
      { name: "العمولات والتسعير", href: "/dashboard/settings?tab=pricing", icon: TrendingUp, key: "settings-pricing" },
      { name: "العربون", href: "/dashboard/settings?tab=deposits", icon: Receipt, key: "settings-deposits" },
      { name: "الشحن", href: "/dashboard/settings?tab=shipping", icon: MapPin, key: "settings-shipping" },
      { name: "الخدمات", href: "/dashboard/settings?tab=services", icon: Wrench, key: "settings-services" },
      { name: "النظام", href: "/dashboard/settings?tab=system", icon: Settings, key: "settings-system" },
    ],
  },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isAdmin, isSuperAdmin, logout, user } = useAuthStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [serviceActionCount, setServiceActionCount] = useState(0);
  const [expandedMenu, setExpandedMenu] = useState<string | null>(null);

  const loadUnreadCount = async () => {
    try {
      const data = await apiClient.getUnreadNotificationsCount();
      setUnreadCount(data.count || 0);
    } catch (error) {
      console.error("Error loading unread count:", error);
    }
  };

  const loadServiceActionCount = async () => {
    try {
      const data = await apiClient.getServiceRequestActionCount();
      setServiceActionCount(data.count || 0);
    } catch (error) {
      console.error("Error loading service request action count:", error);
    }
  };

  useEffect(() => {
    if (isAuthenticated && isAdmin()) {
      loadUnreadCount();
      loadServiceActionCount();
      const interval = setInterval(() => {
        loadUnreadCount();
        loadServiceActionCount();
      }, 44220); // Refresh every 30 seconds
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, isAdmin]);

  if (!isAuthenticated || !isAdmin()) {
    return null;
  }

  // Hiding the entry is a courtesy, not a control: SuperAdminGuard on the API
  // is what actually refuses an ordinary admin who types the URL directly.
  const visibleNavigation = navigation.filter(
    (item: any) => !item.superAdminOnly || isSuperAdmin(),
  );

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
    <div className="flex min-h-screen flex-col md:flex-row bg-background">
      <NotificationAlerts />
      {/* Sidebar */}
      <aside className="hidden w-64 border-e bg-muted/40 md:block">
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center border-b px-6">
            <MontraLogo size="sm" descriptor="لوحة الإدارة" />
          </div>
          <nav className="flex-1 space-y-1 p-4">
            {visibleNavigation.map((item: any) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(item.href + "/");
              const isSubmenuOpen = expandedMenu === item.key;
              const hasSubmenu = item.submenu && item.submenu.length > 0;

              if (hasSubmenu) {
                return (
                  <div key={item.name}>
                    <button
                      onClick={() =>
                        setExpandedMenu(isSubmenuOpen ? null : item.key)
                      }
                      className={cn(
                        "w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      {item.name}
                      <span className="ms-auto text-xs">
                        {isSubmenuOpen ? "▼" : "◀"}
                      </span>
                    </button>
                    {isSubmenuOpen && (
                      <div className="ms-4 space-y-1 mt-1 ps-2 border-s">
                        {item.submenu.map((subitem: any) => {
                          const SubIcon = subitem.icon;
                          const isSubActive =
                            pathname === subitem.href ||
                            pathname.startsWith(subitem.href + "/");
                          return (
                            <Link
                              key={subitem.name}
                              href={subitem.href}
                              className={cn(
                                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                                isSubActive
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
                              )}
                            >
                              <SubIcon className="h-4 w-4" />
                              {subitem.name}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.name}
                  {item.key === "service-requests" && serviceActionCount > 0 && (
                    <Badge className="ms-auto h-5 min-w-5 justify-center px-1 text-xs">
                      {serviceActionCount > 9 ? "9+" : serviceActionCount}
                    </Badge>
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="border-t p-4">
            <div className="mb-2 px-3 py-2 text-sm text-muted-foreground">
              {user?.name || "مسؤول النظام"}
            </div>
            <Button
              variant="ghost"
              className="w-full justify-start"
              onClick={handleLogout}
            >
              <LogOut className="me-2 h-4 w-4" />
              تسجيل الخروج
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile menu */}
      <div className="md:hidden">
        <div className="flex h-16 items-center justify-between border-b px-4">
          <MontraLogo size="sm" />
          <Button
            variant="ghost"
            size="icon"
            aria-label={mobileMenuOpen ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
        </div>
        {mobileMenuOpen && (
          <div className="border-b bg-muted/40">
            <nav className="space-y-1 p-4">
              {visibleNavigation.map((item: any) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  pathname.startsWith(item.href + "/");
                const isSubmenuOpen = expandedMenu === item.key;
                const hasSubmenu = item.submenu && item.submenu.length > 0;

                if (hasSubmenu) {
                  return (
                    <div key={item.name}>
                      <button
                        onClick={() =>
                          setExpandedMenu(isSubmenuOpen ? null : item.key)
                        }
                        className={cn(
                          "w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <Icon className="h-5 w-5" />
                        {item.name}
                        <span className="ms-auto text-xs">
                          {isSubmenuOpen ? "▼" : "◀"}
                        </span>
                      </button>
                      {isSubmenuOpen && (
                        <div className="ms-4 space-y-1 mt-1 ps-2 border-s">
                          {item.submenu.map((subitem: any) => {
                            const SubIcon = subitem.icon;
                            const isSubActive =
                              pathname === subitem.href ||
                              pathname.startsWith(subitem.href + "/");
                            return (
                              <Link
                                key={subitem.name}
                                href={subitem.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className={cn(
                                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                                  isSubActive
                                    ? "bg-primary text-primary-foreground"
                                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                )}
                              >
                                <SubIcon className="h-4 w-4" />
                                {subitem.name}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {item.name}
                    {item.key === "service-requests" && serviceActionCount > 0 && (
                      <Badge className="ms-auto h-5 min-w-5 justify-center px-1 text-xs">
                        {serviceActionCount > 9 ? "9+" : serviceActionCount}
                      </Badge>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      {/* Main content */}
      <main className="min-w-0 flex-1 overflow-auto">
        <div className="container mx-auto p-4 md:p-8">
          <div className="flex justify-end mb-4">
            <Button variant="outline" size="icon" asChild className="relative">
              <Link href="/dashboard/notifications">
                <Bell className="h-5 w-5" />
                <span className="sr-only">الإشعارات</span>
                {unreadCount > 0 && (
                  <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </Badge>
                )}
              </Link>
            </Button>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
