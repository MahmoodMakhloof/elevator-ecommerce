import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, BarChart3, History, ShoppingCart, Receipt, RotateCcw, Wrench, CalendarCheck,
  LifeBuoy, Box, Wallet, BookOpen, Factory, FolderKanban, ListTree, ShieldCheck,
  Package, FilePlus2, BadgeCheck, Warehouse, FolderTree, Tags, Percent, BookText, FileText,
  HandCoins, Landmark, PiggyBank, Store, Users, UserCog, Image, Newspaper, Star, Building,
  Award, MapPinned, MessageCircle, Bell, Map as MapIcon, Settings, Skull, Plus, Building2, MessageSquare, TrendingUp,
  MapPin, Cog, LineChart, Scale, Handshake, Search,
  Zap, ToggleRight, Globe2, Flag, QrCode, Gift, Gavel, Recycle, Layers, Truck, Archive, PackageX, Banknote, ThumbsDown,
  ClipboardCheck, FlaskConical, PhoneCall, Plug,
} from "lucide-react";

export type NavGroupKey =
  | "home" | "operations" | "cabins" | "projects" | "catalog" | "finance" | "accounts" | "content" | "system" | "archive";

export interface NavGroup { key: NavGroupKey; label: string }

export interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  group: NavGroupKey;
  keywords?: string[];
  superAdminOnly?: boolean;
  /** "palette" = reachable via Cmd+K / breadcrumbs only (settings tabs, create pages, sub-reports). */
  placement: "sidebar" | "palette";
  kind: "page" | "action";
  /** Live count shown on the sidebar item. */
  badge?: "serviceActions" | "withdrawals";
  /** Also open to the FINANCE role (default: ADMIN only). The server enforces the same roles. */
  finance?: boolean;
}

/** Staff roles that may sign in to this panel. */
export type StaffRole = "ADMIN" | "FINANCE";
/** Where a FINANCE user lands (and is sent back to from pages they cannot open). */
export const FINANCE_HOME = "/dashboard/wallet/withdrawals";

export const NAV_GROUPS: NavGroup[] = [
  { key: "home", label: "الرئيسية" },
  { key: "operations", label: "العمليات" },
  { key: "cabins", label: "الكبائن" },
  { key: "projects", label: "المشاريع" },
  { key: "catalog", label: "الكتالوج" },
  { key: "finance", label: "المالية" },
  { key: "accounts", label: "الحسابات" },
  { key: "content", label: "المحتوى" },
  { key: "system", label: "النظام" },
  { key: "archive", label: "الأرشيف" },
];

const D = "/dashboard";
const page = (
  key: string, label: string, path: string, icon: LucideIcon, group: NavGroupKey,
  extra: Partial<NavItem> = {},
): NavItem => ({ key, label, href: `${D}${path}`, icon, group, placement: "sidebar", kind: "page", ...extra });
const hidden = (key: string, label: string, path: string, icon: LucideIcon, group: NavGroupKey, extra: Partial<NavItem> = {}) =>
  page(key, label, path, icon, group, { placement: "palette", ...extra });
const action = (key: string, label: string, path: string, group: NavGroupKey, keywords: string[] = []) =>
  page(key, label, path, Plus, group, { placement: "palette", kind: "action", keywords: ["جديد", "إضافة", ...keywords] });

export const NAV_ITEMS: NavItem[] = [
  // الرئيسية
  page("overview", "لوحة التحكم", "", LayoutDashboard, "home", { keywords: ["الرئيسية", "home"] }),
  page("analytics", "التحليلات", "/analytics", BarChart3, "home", { keywords: ["إحصائيات", "تقارير"] }),
  page("metrics", "المؤشرات", "/metrics", TrendingUp, "home", { keywords: ["النجم الشمالي", "صفقات مؤكدة", "مستخدمون نشطون", "تتبع", "north star"] }),
  hidden("settings-analytics", "إعدادات تتبّع الاستخدام", "/settings?tab=analytics", Settings, "system", { keywords: ["إعدادات", "تتبع", "احتفاظ"] }),
  page("activity", "سجل النشاط", "/activity", History, "home", { keywords: ["لوج", "سجل"] }),
  // العمليات
  page("orders", "الطلبات", "/orders", ShoppingCart, "operations", { keywords: ["أوردر", "orders"] }),
  page("fulfilment", "تنفيذ متعثّر", "/fulfilment", PackageX, "operations", { keywords: ["توفير مورد", "لا يوجد مورد", "فشل التوصيل", "تعذر التوفير", "إسناد يدوي"] }),
  page("order-deposits", "عربون طلبات الأصناف", "/order-deposits", Receipt, "operations", { keywords: ["دفعة مقدمة", "تحويل"] }),
  page("returns", "المرتجعات", "/returns", RotateCcw, "operations", { keywords: ["استرجاع", "استبدال"] }),
  hidden("returns-analytics", "تحليلات المرتجعات", "/returns/analytics", LineChart, "operations"),
  page("part-requests", "السوق المفتوح", "/part-requests", Zap, "operations", { keywords: ["طلبات القطع", "عروض التجار", "سوق"] }),
  page("market-dashboard", "مؤشرات السوق المفتوح", "/market-dashboard", LineChart, "operations", { keywords: ["السوق المفتوح", "مؤشرات", "إحصائيات", "KPI"] }),
  hidden("market-declines", "أسباب اعتذار التجار", "/part-requests/declines", ThumbsDown, "operations", { keywords: ["غير متوفر", "ليس من تخصصي", "لا أعرف السعر", "اعتذار", "رفض الطلب"] }),
  page("market-reports", "بلاغات السوق المفتوح", "/market-reports", Flag, "operations", { keywords: ["بلاغ", "شكوى", "نزاع", "إيقاف تاجر"] }),
  // COMPLETE-MARKET: deal confirmation (GMV), price intelligence, profit switch
  page("deals", "الصفقات المؤكدة", "/deals", HandCoins, "operations", { keywords: ["اشتريت", "GMV", "صفقة مؤكدة", "مستعمل", "خدمات", "مناقصات", "ترسية"] }),
  hidden("market-deals", "تفاصيل صفقات السوق المفتوح والمستعمل", "/market-deals", HandCoins, "operations", { keywords: ["اشتريت", "تحويل", "نسبة الإجابة", "صفقة مؤكدة"] }),
  page("growth", "مؤشرات النمو", "/growth", TrendingUp, "operations", { keywords: ["نمو", "سرعة العروض", "تكلفة الطلب", "مصادر", "إعلانات", "growth"] }),
  page("seo", "بحث جوجل (SEO)", "/seo", Globe2, "operations", { keywords: ["seo", "جوجل", "كلمات", "صفحات", "search console", "ظهور", "ترتيب"] }),
  page("growth-qr", "ملصقات QR", "/growth-qr", QrCode, "operations", { keywords: ["qr", "ملصق", "كود", "حملة", "مصدر", "اعلان"] }),
  page("referrals", "هات زميلك", "/referrals", Gift, "operations", { keywords: ["دعوة", "إحالة", "مكافأة", "referral", "زميل", "مشبوه"] }),
  page("approvals", "طابور الموافقات", "/approvals", ClipboardCheck, "operations", { keywords: ["موافقة", "مراجعة", "إيصالات", "مسؤول", "مهلة", "مكافأة صفقة", "approvals"] }),
  page("pilot", "المرحلة التجريبية", "/pilot", FlaskConical, "operations", { keywords: ["تجريبي", "pilot", "مناطق", "أقسام مخفية", "قائمة انتظار", "القاهرة الكبرى"] }),
  page("act-as", "اشتغل باسم عميل", "/act-as", UserCog, "operations", { keywords: ["بالنيابة", "ادخل كأنه", "مكالمة", "مبيعات", "رقم", "impersonate", "act as"] }),
  page("concierge", "تسجيل طلب مكالمة", "/concierge", PhoneCall, "operations", { keywords: ["مكالمة", "تليفون", "واتساب", "طلب بالنيابة", "كونسيرج", "concierge"] }),
  page("supplier-tasks", "الطلب اللي ما اتلبّاش", "/supplier-tasks", Search, "operations", { keywords: ["ما اتلبّاش", "دوّر على مورّد", "طلب بلا عروض", "مهمة مورّد", "unmet"] }),
  page("concierge-offers", "مونترا كوسيط", "/concierge-offers", Handshake, "operations", { keywords: ["عرض بالنيابة", "هامش", "مونترا", "استلام", "تسليم", "concierge"] }),
  page("market-chat", "المحادثات المُدارة", "/market-chat", MessageSquare, "operations", { keywords: ["محادثة", "سوق مُدار", "رقم", "حجب", "نزاع", "chat", "managed"] }),
  page("assistant-notes", "ما تعلّمه المساعد", "/assistant-notes", MessageSquare, "operations", { keywords: ["مساعد", "بوت", "ذكاء", "تعلم", "بحث", "assistant", "ai", "learning"] }),
  page("market-payments", "مدفوعات السوق المُدار", "/market-payments", Wallet, "operations", { keywords: ["دفع", "إيصال", "فاتورة", "تحويل", "نزاع", "تسوية", "استرداد", "محتجز", "market payments"] }),
  page("market-prices", "ذكاء الأسعار", "/market-prices", TrendingUp, "operations", { keywords: ["أسعار", "متوسط السوق", "وسيط", "CSV"] }),
  page("founding-partners", "التجار المؤسسون", "/founding-partners", Award, "operations", { keywords: ["تاجر مؤسس", "مورد مؤسس", "مصنع مؤسس", "مقاعد", "founding", "أوائل"] }),
  page("market-settings", "تحقيق الدخل في السوق المفتوح", "/market-settings", Settings, "operations", { keywords: ["مرحلة", "اشتراك التجار", "حد شهري", "إنقاذ", "market.phase"] }),
  // PROVIDERS: services directory and «اطلب فني»
  page("providers", "الفنيون والشركات", "/providers", Users, "operations", { keywords: ["فني", "شركة صيانة", "اطلب فني", "مقدّم خدمة", "دليل"] }),
  page("providers-instant", "طلبات الفنيين الفورية", "/providers/instant", Zap, "operations", { keywords: ["فوري", "أوبر", "فني", "توزيع", "موجات"] }),
  page("providers-jobs", "طلبات الفنيين", "/providers/jobs", Wrench, "operations", { keywords: ["اطلب فني", "طلب فني"] }),
  hidden("providers-categories", "أقسام الخدمات", "/providers/categories", Layers, "operations", { keywords: ["قسم", "خدمة", "سقالات", "لف مواتير", "أوناش"] }),
  page("providers-contracts", "عقود الصيانة", "/providers/contracts", FileText, "operations", { keywords: ["عقد", "صيانة شهرية", "زيارة", "فني"] }),
  hidden("providers-reviews","تقييمات مقدّمي الخدمة", "/providers/reviews", Star, "operations", { keywords: ["تقييم", "فني"] }),
  hidden("providers-subscriptions", "اشتراكات مقدّمي الخدمة", "/providers/subscriptions", Wallet, "operations", { keywords: ["اشتراك", "إيصال", "فني"] }),
  page("providers-reports", "بلاغات خدمات الفنيين", "/providers/reports", Flag, "operations", { keywords: ["بلاغ", "فني"] }),
  hidden("providers-settings", "إعدادات خدمات الفنيين", "/providers/settings", Settings, "operations", { keywords: ["مرحلة", "اشتراك", "عمولة", "فني", "مؤشرات"] }),
  page("tenders", "المناقصات", "/tenders", Gavel, "operations", { keywords: ["مناقصة", "عطاءات", "ترسية", "شركات"] }),
  // USED-MARKET: سوق المستعمل (safety approvals, moderation, reports, KPIs)
  page("used-market", "سوق المستعمل", "/used-market", Recycle, "operations", { keywords: ["مستعمل", "فائض", "إعلانات", "قطع أمان", "مطلوب"] }),

  page("support", "الدعم", "/support", LifeBuoy, "operations", { keywords: ["تذاكر", "شكاوى"] }),
  // الكبائن
  page("cabin-orders", "طلبات الكبائن", "/cabin-orders", Box, "cabins", { keywords: ["كابينة"] }),
  page("cabin-deposits", "عربون الكبائن", "/cabin-orders/deposits", Wallet, "cabins"),
  page("cabin-conversion", "تحويل التصاميم إلى طلبات", "/cabin-orders/conversion", Percent, "cabins", { keywords: ["استوديو", "تصميم", "تذكير"] }),
  page("cabin-catalog", "كتالوج الكبائن", "/cabin-catalog", BookOpen, "cabins", { keywords: ["تشطيبات", "خامات"] }),
  page("cabin-manufacturers", "مصانع الكبائن", "/cabin-manufacturers", Factory, "cabins", { keywords: ["مصنع"] }),
  // المشاريع
  page("projects", "المشاريع", "/projects", FolderKanban, "projects", { keywords: ["قوائم المواد", "BOM"] }),
  page("bom-patterns", "قوالب قوائم المواد", "/bom-patterns", ListTree, "projects", { keywords: ["BOM", "بوم"] }),
  page("bom-coverage", "تغطية قوائم المواد", "/bom-patterns/coverage", ShieldCheck, "projects", { keywords: ["BOM"] }),
  // الكتالوج
  page("items", "الأصناف", "/items", Package, "catalog", { keywords: ["منتجات", "قطع غيار"] }),
  page("item-requests", "طلبات إضافة الأصناف", "/item-requests", FilePlus2, "catalog"),
  page("pending-review", "مراجعة الأسعار", "/listings/pending-review", BadgeCheck, "catalog", { keywords: ["عروض الموردين"] }),
  page("stock", "المخزون", "/stock", Warehouse, "catalog"),
  page("categories", "التصنيفات", "/categories", FolderTree, "catalog", { keywords: ["فئات"] }),
  page("brands", "العلامات التجارية", "/brands", Tags, "catalog", { keywords: ["ماركات", "براندات"] }),
  // المالية
  page("commissions", "سجلات العمولات", "/commissions", Percent, "finance"),
  page("commission-ledger", "دفتر العمولات", "/commissions/ledger", BookText, "finance"),
  page("invoices", "الفواتير", "/invoices", FileText, "finance"),
  page("supplier-payouts", "مستحقات الموردين", "/commissions/supplier-payouts", HandCoins, "finance"),
  page("commission-payments", "سداد المستحقات", "/commissions/payments", Receipt, "finance", { keywords: ["إيصال", "تحويل", "مورد", "فاتورة"] }),
  page("margin-report", "الهامش المعروض والفعلي", "/financial/margins", Scale, "finance", { keywords: ["هامش", "مورد مسعر", "ربح"] }),
  page("shipping-estimates", "تقدير الشحن مقابل الفعلي", "/shipping-estimates", Truck, "finance", { keywords: ["شحن", "تقدير"] }),
  page("trader-balances", "أرصدة التجار", "/financial/traders", Landmark, "finance", { keywords: ["الشؤون المالية"] }),
  page("wallets", "محافظ العملاء", "/wallet", PiggyBank, "finance", { keywords: ["رصيد"], finance: true }),
  page("wallet-withdrawals", "طلبات سحب الرصيد", "/wallet/withdrawals", Banknote, "finance", { keywords: ["سحب", "تحويل", "محفظة", "مرجع التحويل"], badge: "withdrawals", finance: true }),
  page("financial-reviews", "مراجعة مبالغ الإلغاء", "/financial-reviews", Scale, "finance", { keywords: ["استرداد", "إلغاء"], finance: true }),
  page("tender-payments", "إيصالات رسوم المناقصات", "/tenders/payments", Receipt, "finance", { keywords: ["مناقصة", "رسوم", "إيصال", "تحويل"] }),
  page("platform-charges", "فواتير مونترا", "/platform-charges", Receipt, "finance", { keywords: ["عمولة عقود", "تمييز إعلان", "فاتورة", "إيصال", "مورد يدفع", "تحصيل"] }),
  page("monetization", "جاهزية الربح", "/monetization", TrendingUp, "finance", { keywords: ["مفاتيح الربح", "فتح", "مؤشرات", "تاريخ", "ترتيب", "اشتراك", "حصة"] }),
  page("channels", "لوحة القنوات", "/channels", ToggleRight, "finance", { keywords: ["إقفال قناة", "فتح قناة", "مجاني", "مدفوع", "عمولة", "مُدار", "مفتوح", "زر واحد", "قنوات"] }),
  // الحسابات
  page("traders", "التجار", "/traders", Store, "accounts", { keywords: ["موردين"] }),
  page("partner-applications", "طلبات الانضمام", "/partner-applications", Handshake, "accounts", { keywords: ["موردين", "مصانع", "انضمام"] }),
  page("users", "المستخدمون", "/users", Users, "accounts", { keywords: ["عملاء"] }),
  page("verifications", "توثيق الفنيين والشركات", "/verifications", BadgeCheck, "accounts", { keywords: ["فني", "شركة", "توثيق", "مستندات"] }),
  page("admins", "حسابات المسؤولين", "/admins", UserCog, "accounts", { superAdminOnly: true }),
  // المحتوى
  page("banners", "البانرات", "/banners", Image, "content"),
  page("blogs", "المدونة", "/blogs", Newspaper, "content", { keywords: ["مقالات"] }),
  page("fault-codes", "أكواد الأعطال", "/fault-codes", Cog, "content", { keywords: ["كود عطل", "اعطال", "كارت", "انفرتر", "error code", "fault", "سيو"] }),
  page("blog-categories", "تصنيفات المقالات", "/blog-categories", FolderTree, "content"),
  page("reviews", "تقييمات العملاء", "/reviews", Star, "content"),
  page("completed-projects", "مشاريع نفذناها", "/completed-projects", Building, "content", { keywords: ["أعمالنا"] }),
  page("showcase-clients", "أهم عملائنا", "/showcase-clients", BadgeCheck, "content", { keywords: ["عملاء", "شركاء", "لوجو"] }),
  page("sections", "المناطق", "/sections", MapPinned, "content"),
  // النظام
  page("whatsapp", "واتساب", "/whatsapp", MessageCircle, "system"),
  page("notifications", "الإشعارات", "/notifications", Bell, "system", { finance: true }),
  page("countries", "الدول", "/countries", Globe2, "system", { keywords: ["دولة", "السعودية", "تفعيل", "عملة"] }),
  page("service-coverage", "تغطية المحافظات", "/service-coverage", MapIcon, "system"),
  page("settings", "الإعدادات", "/settings", Settings, "system"),
  page("security", "الأمان والتحقق بخطوتين", "/security", ShieldCheck, "system", { keywords: ["2FA", "TOTP", "المصادقة", "رمز التحقق", "كلمة المرور", "أمان"] }),
  page("integrations", "الربط مع ERP", "/integrations", Plug, "system", { superAdminOnly: true, keywords: ["API", "مفتاح", "ويب هوك", "webhook", "نظام خارجي", "ربط", "تكامل"] }),
  page("danger-zone", "منطقة الخطر", "/danger-zone", Skull, "system", { superAdminOnly: true }),
  // الأرشيف: legacy flows kept readable (data is never deleted); the live ones are the providers pages.
  page("service-requests", "حجوزات المعاينة السابقة", "/service-requests", Wrench, "archive", { keywords: ["تركيب", "معاينة", "طلبات الخدمة", "قديم"], badge: "serviceActions" }),
  page("maintenance", "عقود الصيانة القديمة", "/maintenance", CalendarCheck, "archive", { keywords: ["اشتراك", "زيارات", "قديم"] }),
  // Settings tabs (palette only)
  hidden("settings-contact", "التواصل والسوشيال", "/settings?tab=contact", MessageSquare, "system", { keywords: ["إعدادات"] }),
  hidden("settings-company", "بيانات الشركة", "/settings?tab=company", Building2, "system", { keywords: ["إعدادات"] }),
  hidden("settings-pricing", "العمولات والتسعير", "/settings?tab=pricing", TrendingUp, "system", { keywords: ["إعدادات", "هامش"] }),
  hidden("settings-deposits", "إعدادات العربون", "/settings?tab=deposits", Receipt, "system", { keywords: ["إعدادات"] }),
  hidden("settings-shipping", "الشحن", "/settings?tab=shipping", MapPin, "system", { keywords: ["إعدادات", "توصيل"] }),
  hidden("settings-services", "الخدمات", "/settings?tab=services", Wrench, "system", { keywords: ["إعدادات"] }),
  hidden("settings-tenders", "إعدادات المناقصات", "/settings?tab=tenders", Gavel, "system", { keywords: ["إعدادات", "رسوم", "مناقصة"] }),
  hidden("settings-used-market", "إعدادات سوق المستعمل", "/settings?tab=usedMarket", Recycle, "system", { keywords: ["إعدادات", "مستعمل", "قطع أمان"] }),
  hidden("settings-system", "إعدادات النظام", "/settings?tab=system", Cog, "system", { keywords: ["إعدادات"] }),
  hidden("settings-all", "كل الإعدادات (حسب المجال)", "/settings?tab=all", Settings, "system", { keywords: ["إعدادات", "مفاتيح الربح", "نسب", "حدود", "رسوم", "مدد", "settings"] }),
  hidden("geo-egypt", "محافظات مصر والإعدادات التجارية", "/countries/EG", MapPinned, "system", { keywords: ["محافظة", "منطقة", "عملة", "ضريبة", "طرق الدفع", "الهاتف"] }),
  // Quick actions (palette only)
  action("new-item", "صنف جديد", "/items/new", "catalog"),
  action("new-trader", "تاجر جديد", "/traders/new", "accounts", ["مورد"]),
  action("new-banner", "بانر جديد", "/banners/new", "content"),
  action("new-blog", "مقال جديد", "/blogs/new", "content"),
  action("new-bom-pattern", "قالب قائمة مواد جديد", "/bom-patterns/new", "projects", ["BOM"]),
  action("new-cabin-manufacturer", "مصنع كبائن جديد", "/cabin-manufacturers/new", "cabins"),
  action("new-category", "تصنيف جديد", "/categories/new", "catalog"),
  action("new-brand", "علامة تجارية جديدة", "/brands/new", "catalog"),
  action("new-section", "منطقة جديدة", "/sections/new", "content"),
];

/** Legacy routes that only redirect to a settings tab. */
export const REDIRECT_STUBS = [`${D}/settings/company`, `${D}/settings/system`, `${D}/shipping-rates`];

/** FINANCE sees only the pages marked `finance`; ADMIN sees everything (super-admin pages aside). */
export function getNavItems(isSuperAdmin: boolean, role: StaffRole = "ADMIN"): NavItem[] {
  return NAV_ITEMS.filter((i) => (!i.superAdminOnly || isSuperAdmin) && (role === "ADMIN" || i.finance === true));
}

export function getSidebarGroups(isSuperAdmin: boolean, role: StaffRole = "ADMIN") {
  const items = getNavItems(isSuperAdmin, role).filter((i) => i.placement === "sidebar");
  return NAV_GROUPS.map((group) => ({ group, items: items.filter((i) => i.group === group.key) }))
    .filter((g) => g.items.length > 0);
}

function pathMatches(itemPath: string, pathname: string): boolean {
  if (itemPath === D) return pathname === D;
  return pathname === itemPath || pathname.startsWith(itemPath + "/");
}

/**
 * Longest matching path wins. Actions and ?tab= entries never activate: the
 * settings page stays highlighted and resolveBreadcrumbs adds the tab label.
 * `search` is accepted for API symmetry with resolveBreadcrumbs.
 */
export function findActiveItem(pathname: string, _search: string, items: NavItem[]): NavItem | undefined {
  let best: NavItem | undefined;
  let bestLen = -1;
  for (const item of items) {
    if (item.kind === "action" || item.href.includes("?")) continue;
    if (!pathMatches(item.href, pathname)) continue;
    if (item.href.length > bestLen) { best = item; bestLen = item.href.length; }
  }
  return best;
}

export function isNavItemActive(item: NavItem, pathname: string, search: string, items: NavItem[]): boolean {
  return findActiveItem(pathname, search, items)?.key === item.key;
}

/**
 * May this role open the page? ADMIN: always. FINANCE: only pages under a
 * `finance` item (its own path or a detail below it), never the overview.
 */
export function canRoleOpen(pathname: string, role: StaffRole): boolean {
  if (role === "ADMIN") return true;
  const active = findActiveItem(pathname, "", NAV_ITEMS);
  return !!active && active.finance === true;
}

export interface Crumb { label: string; href?: string }

export function resolveBreadcrumbs(pathname: string, search = ""): Crumb[] {
  const items = NAV_ITEMS;
  const active = findActiveItem(pathname, search, items);
  if (!active) return [];
  if (active.key === "overview") return [{ label: active.label }];
  const group = NAV_GROUPS.find((g) => g.key === active.group)!;
  const crumbs: Crumb[] = [{ label: group.label }];
  const rest = pathname.slice(active.href.length).split("/").filter(Boolean);
  const tab = new URLSearchParams(search).get("tab");
  const tabItem = tab ? items.find((i) => i.href === `${active.href}?tab=${tab}`) : undefined;
  if (rest.length === 0 && !tabItem) {
    crumbs.push({ label: active.label });
    return crumbs;
  }
  crumbs.push({ label: active.label, href: active.href });
  if (tabItem) crumbs.push({ label: tabItem.label });
  else if (rest[0] === "new") {
    const create = items.find((i) => i.kind === "action" && i.href === `${active.href}/new`);
    crumbs.push({ label: create?.label ?? "إضافة" });
  } else if (rest[rest.length - 1] === "edit") crumbs.push({ label: "تعديل" });
  else crumbs.push({ label: "تفاصيل" });
  return crumbs;
}
