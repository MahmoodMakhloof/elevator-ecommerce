import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, BarChart3, History, ShoppingCart, Receipt, RotateCcw, Wrench,
  LifeBuoy, Box, Wallet, BookOpen, Factory, FolderKanban, ListTree, ShieldCheck,
  Package, FilePlus2, BadgeCheck, Warehouse, FolderTree, Tags, Percent, BookText, FileText,
  HandCoins, Landmark, PiggyBank, Store, Users, UserCog, Image, Newspaper, Star, Building,
  Award, MapPinned, MessageCircle, Bell, Settings, Skull, Plus, Building2, MessageSquare, TrendingUp,
  MapPin, Cog, LineChart, Scale, Handshake, Search, Sparkles,
  Zap, ToggleRight, Globe2, Flag, QrCode, Gift, Gavel, Recycle, Layers, Truck, PackageX, Banknote, ThumbsDown,
  ClipboardCheck, FlaskConical, PhoneCall, Plug, Calculator,
} from "lucide-react";

export type NavGroupKey =
  | "home" | "store" | "market" | "services" | "cabins" | "finance" | "customers" | "reports" | "content" | "system";

export interface NavGroup { key: NavGroupKey; label: string; icon: LucideIcon }

export interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  group: NavGroupKey;
  keywords?: string[];
  superAdminOnly?: boolean;
  /**
   * "sidebar" = an entry of the menu.
   * "tab" = a page beside a menu entry (`of`): shown as a tab on top of that page, not in the menu.
   * "palette" = reachable via Cmd+K / breadcrumbs only (settings tabs, create pages).
   */
  placement: "sidebar" | "tab" | "palette";
  /** For a tab: the key of its menu entry. */
  of?: string;
  /** Short name on the tab bar (the entry itself and its tabs). */
  tab?: string;
  kind: "page" | "action";
  /** Also open to the FINANCE role (default: ADMIN only). The server enforces the same roles. */
  finance?: boolean;
}

/** Staff roles that may sign in to this panel. */
export type StaffRole = "ADMIN" | "FINANCE";
/** Where a FINANCE user lands (and is sent back to from pages they cannot open). */
export const FINANCE_HOME = "/dashboard/wallet/withdrawals";

/** Order of the menu. «home» has no heading: its pages are always in view. */
export const NAV_GROUPS: NavGroup[] = [
  { key: "home", label: "الرئيسية", icon: LayoutDashboard },
  { key: "store", label: "المتجر", icon: ShoppingCart },
  { key: "market", label: "السوق المفتوح", icon: Zap },
  { key: "services", label: "الفنيون والشركات", icon: Wrench },
  { key: "cabins", label: "الكبائن", icon: Box },
  { key: "customers", label: "العملاء والدعم", icon: Users },
  { key: "finance", label: "المالية", icon: Wallet },
  { key: "reports", label: "التقارير والنمو", icon: TrendingUp },
  { key: "content", label: "محتوى الموقع", icon: Newspaper },
  { key: "system", label: "الإعدادات", icon: Settings },
];

const D = "/dashboard";
const page = (
  key: string, label: string, path: string, icon: LucideIcon, group: NavGroupKey,
  extra: Partial<NavItem> = {},
): NavItem => ({ key, label, href: `${D}${path}`, icon, group, placement: "sidebar", kind: "page", ...extra });
/** A page beside `of`: a tab on top of it. */
const tab = (of: string, name: string, key: string, label: string, path: string, icon: LucideIcon, group: NavGroupKey, extra: Partial<NavItem> = {}) =>
  page(key, label, path, icon, group, { placement: "tab", of, tab: name, ...extra });
const hidden = (key: string, label: string, path: string, icon: LucideIcon, group: NavGroupKey, extra: Partial<NavItem> = {}) =>
  page(key, label, path, icon, group, { placement: "palette", ...extra });
const action = (key: string, label: string, path: string, group: NavGroupKey, keywords: string[] = []) =>
  page(key, label, path, Plus, group, { placement: "palette", kind: "action", keywords: ["جديد", "إضافة", ...keywords] });

export const NAV_ITEMS: NavItem[] = [
  // الرئيسية
  page("overview", "لوحة التحكم", "", LayoutDashboard, "home", { keywords: ["الرئيسية", "home", "تحتاج إجراء"] }),
  page("approvals", "طابور الموافقات", "/approvals", ClipboardCheck, "home", { keywords: ["موافقة", "مراجعة", "إيصالات", "مسؤول", "مهلة", "مكافأة صفقة", "approvals"] }),

  // المتجر
  page("items", "الأصناف", "/items", Package, "store", { tab: "كل الأصناف", keywords: ["منتجات", "منتج", "قطع غيار", "صورة", "صور"] }),
  tab("items", "طلبات إضافة", "item-requests", "طلبات إضافة الأصناف", "/item-requests", FilePlus2, "store"),
  tab("items", "مراجعة الأسعار", "pending-review", "مراجعة الأسعار", "/listings/pending-review", BadgeCheck, "store", { keywords: ["عروض الموردين"] }),
  tab("items", "المخزون", "stock", "المخزون", "/stock", Warehouse, "store"),
  page("categories", "التصنيفات", "/categories", FolderTree, "store", { keywords: ["فئات", "أقسام", "كاتيجوري"] }),
  page("brands", "العلامات التجارية", "/brands", Tags, "store", { keywords: ["ماركات", "براندات"] }),
  page("orders", "الطلبات", "/orders", ShoppingCart, "store", { tab: "كل الطلبات", keywords: ["أوردر", "orders"] }),
  tab("orders", "متعثّر", "fulfilment", "تنفيذ متعثّر", "/fulfilment", PackageX, "store", { keywords: ["توفير مورد", "لا يوجد مورد", "فشل التوصيل", "تعذر التوفير", "إسناد يدوي"] }),
  tab("orders", "العربون", "order-deposits", "عربون طلبات الأصناف", "/order-deposits", Receipt, "store", { keywords: ["دفعة مقدمة", "تحويل"] }),
  page("returns", "المرتجعات", "/returns", RotateCcw, "store", { tab: "كل المرتجعات", keywords: ["استرجاع", "استبدال"] }),
  tab("returns", "تحليلات", "returns-analytics", "تحليلات المرتجعات", "/returns/analytics", LineChart, "store"),

  // السوق المفتوح
  page("part-requests", "طلبات القطع", "/part-requests", Zap, "market", { tab: "كل الطلبات", keywords: ["السوق المفتوح", "عروض التجار", "سوق"] }),
  tab("part-requests", "ما اتلبّاش", "supplier-tasks", "الطلب اللي ما اتلبّاش", "/supplier-tasks", Search, "market", { keywords: ["ما اتلبّاش", "دوّر على مورّد", "طلب بلا عروض", "مهمة مورّد", "unmet"] }),
  tab("part-requests", "أسباب الاعتذار", "market-declines", "أسباب اعتذار التجار", "/part-requests/declines", ThumbsDown, "market", { keywords: ["غير متوفر", "ليس من تخصصي", "لا أعرف السعر", "اعتذار", "رفض الطلب"] }),
  tab("part-requests", "البلاغات", "market-reports", "بلاغات السوق المفتوح", "/market-reports", Flag, "market", { keywords: ["بلاغ", "شكوى", "نزاع", "إيقاف تاجر"] }),
  page("deals", "الصفقات المؤكدة", "/deals", HandCoins, "market", { tab: "كل الأسواق", keywords: ["اشتريت", "GMV", "صفقة مؤكدة", "مستعمل", "خدمات", "مناقصات", "ترسية"] }),
  tab("deals", "المفتوح والمستعمل بالتفصيل", "market-deals", "تفاصيل صفقات السوق المفتوح والمستعمل", "/market-deals", HandCoins, "market", { keywords: ["اشتريت", "تحويل", "نسبة الإجابة", "صفقة مؤكدة"] }),
  page("used-market", "سوق المستعمل", "/used-market", Recycle, "market", { keywords: ["مستعمل", "فائض", "إعلانات", "قطع أمان", "مطلوب"] }),
  page("tenders", "المناقصات", "/tenders", Gavel, "market", { tab: "كل المناقصات", keywords: ["مناقصة", "عطاءات", "ترسية", "شركات"] }),
  tab("tenders", "إيصالات الرسوم", "tender-payments", "إيصالات رسوم المناقصات", "/tenders/payments", Receipt, "market", { keywords: ["مناقصة", "رسوم", "إيصال", "تحويل"] }),
  page("traders", "التجار", "/traders", Store, "market", { tab: "كل التجار", keywords: ["موردين"] }),
  tab("traders", "طلبات الانضمام", "partner-applications", "طلبات الانضمام", "/partner-applications", Handshake, "market", { keywords: ["موردين", "مصانع", "انضمام"] }),
  tab("traders", "المؤسسون", "founding-partners", "التجار المؤسسون", "/founding-partners", Award, "market", { keywords: ["تاجر مؤسس", "مورد مؤسس", "مصنع مؤسس", "مقاعد", "founding", "أوائل"] }),
  page("market-prices", "ذكاء الأسعار", "/market-prices", TrendingUp, "market", { keywords: ["أسعار", "متوسط السوق", "وسيط", "CSV"] }),
  page("concierge-offers", "مونترا كوسيط", "/concierge-offers", Handshake, "market", { tab: "العروض", keywords: ["عرض بالنيابة", "هامش", "مونترا", "استلام", "تسليم", "concierge"] }),
  tab("concierge-offers", "المحادثات", "market-chat", "المحادثات المُدارة", "/market-chat", MessageSquare, "market", { keywords: ["محادثة", "سوق مُدار", "رقم", "حجب", "نزاع", "chat", "managed"] }),
  tab("concierge-offers", "المدفوعات", "market-payments", "مدفوعات السوق المُدار", "/market-payments", Wallet, "market", { keywords: ["دفع", "إيصال", "فاتورة", "تحويل", "نزاع", "تسوية", "استرداد", "محتجز", "market payments"] }),

  // الفنيون والشركات
  page("providers-jobs", "طلبات الفنيين", "/providers/jobs", Wrench, "services", { tab: "كل الطلبات", keywords: ["اطلب فني", "طلب فني"] }),
  tab("providers-jobs", "الفورية", "providers-instant", "طلبات الفنيين الفورية", "/providers/instant", Zap, "services", { keywords: ["فوري", "أوبر", "فني", "توزيع", "موجات"] }),
  page("providers-contracts", "عقود الصيانة", "/providers/contracts", FileText, "services", { keywords: ["عقد", "صيانة شهرية", "زيارة", "فني"] }),
  page("providers", "الفنيون والشركات", "/providers", Users, "services", { tab: "الدليل", keywords: ["فني", "شركة صيانة", "اطلب فني", "مقدّم خدمة", "دليل"] }),
  tab("providers", "التوثيق", "verifications", "توثيق الفنيين والشركات", "/verifications", BadgeCheck, "services", { keywords: ["فني", "شركة", "توثيق", "مستندات"] }),
  tab("providers", "البلاغات", "providers-reports", "بلاغات خدمات الفنيين", "/providers/reports", Flag, "services", { keywords: ["بلاغ", "فني"] }),
  tab("providers", "التقييمات", "providers-reviews", "تقييمات مقدّمي الخدمة", "/providers/reviews", Star, "services", { keywords: ["تقييم", "فني"] }),
  tab("providers", "الاشتراكات", "providers-subscriptions", "اشتراكات مقدّمي الخدمة", "/providers/subscriptions", Wallet, "services", { keywords: ["اشتراك", "إيصال", "فني"] }),
  page("lift-prices", "أسعار المصاعد", "/lift-prices", Calculator, "services", { keywords: ["حاسبة", "سعر أسانسير", "تركيب", "سعر الدور", "صيانة شهرية", "أسعار الحاسبة", "calculator"] }),
  page("providers-settings", "إعدادات الخدمات", "/providers/settings", Settings, "services", { tab: "المرحلة والمؤشرات", keywords: ["مرحلة", "اشتراك", "عمولة", "فني", "مؤشرات"] }),
  tab("providers-settings", "أقسام الخدمات", "providers-categories", "أقسام الخدمات", "/providers/categories", Layers, "services", { keywords: ["قسم", "خدمة", "سقالات", "لف مواتير", "أوناش"] }),

  // الكبائن
  page("cabin-orders", "طلبات الكبائن", "/cabin-orders", Box, "cabins", { tab: "كل الطلبات", keywords: ["كابينة"] }),
  tab("cabin-orders", "العربون", "cabin-deposits", "عربون الكبائن", "/cabin-orders/deposits", Wallet, "cabins"),
  tab("cabin-orders", "من تصميم لطلب", "cabin-conversion", "تحويل التصاميم إلى طلبات", "/cabin-orders/conversion", Percent, "cabins", { keywords: ["استوديو", "تصميم", "تذكير"] }),
  page("cabin-catalog", "كتالوج الكبائن", "/cabin-catalog", BookOpen, "cabins", { keywords: ["تشطيبات", "خامات"] }),
  page("cabin-manufacturers", "مصانع الكبائن", "/cabin-manufacturers", Factory, "cabins", { keywords: ["مصنع"] }),

  // العملاء والدعم
  page("users", "المستخدمون", "/users", Users, "customers", { keywords: ["عملاء"] }),
  page("act-as", "اشتغل باسم عميل", "/act-as", UserCog, "customers", { tab: "ادخل كأنه", keywords: ["بالنيابة", "ادخل كأنه", "مكالمة", "مبيعات", "رقم", "impersonate", "act as"] }),
  tab("act-as", "سجّل طلب مكالمة", "concierge", "تسجيل طلب مكالمة", "/concierge", PhoneCall, "customers", { keywords: ["مكالمة", "تليفون", "واتساب", "طلب بالنيابة", "كونسيرج", "concierge"] }),
  page("whatsapp", "واتساب", "/whatsapp", MessageCircle, "customers"),
  page("support", "الدعم", "/support", LifeBuoy, "customers", { keywords: ["تذاكر", "شكاوى"] }),
  page("assistant-notes", "ما تعلّمه المساعد", "/assistant-notes", Sparkles, "customers", { keywords: ["مساعد", "بوت", "ذكاء", "تعلم", "بحث", "assistant", "ai", "learning"] }),
  page("reviews", "تقييمات العملاء", "/reviews", Star, "customers"),
  page("referrals", "هات زميلك", "/referrals", Gift, "customers", { keywords: ["دعوة", "إحالة", "مكافأة", "referral", "زميل", "مشبوه"] }),

  // المالية
  page("wallets", "محافظ العملاء", "/wallet", PiggyBank, "finance", { tab: "المحافظ", keywords: ["رصيد"], finance: true }),
  tab("wallets", "طلبات السحب", "wallet-withdrawals", "طلبات سحب الرصيد", "/wallet/withdrawals", Banknote, "finance", { keywords: ["سحب", "تحويل", "محفظة", "مرجع التحويل"], finance: true }),
  page("commissions", "العمولات", "/commissions", Percent, "finance", { tab: "السجلات" }),
  tab("commissions", "الدفتر", "commission-ledger", "دفتر العمولات", "/commissions/ledger", BookText, "finance"),
  tab("commissions", "الفواتير", "invoices", "فواتير العمولات", "/invoices", FileText, "finance"),
  tab("commissions", "السداد", "commission-payments", "سداد المستحقات", "/commissions/payments", Receipt, "finance", { keywords: ["إيصال", "تحويل", "مورد", "فاتورة"] }),
  page("trader-balances", "أرصدة التجار", "/financial/traders", Landmark, "finance", { tab: "الأرصدة", keywords: ["الشؤون المالية"] }),
  tab("trader-balances", "مستحقات لهم", "supplier-payouts", "مستحقات الموردين", "/commissions/supplier-payouts", HandCoins, "finance"),
  page("platform-charges", "فواتير مونترا", "/platform-charges", Receipt, "finance", { keywords: ["عمولة عقود", "تمييز إعلان", "فاتورة", "إيصال", "مورد يدفع", "تحصيل"] }),
  page("channels", "القنوات والربح", "/channels", ToggleRight, "finance", { tab: "القنوات", keywords: ["لوحة القنوات", "إقفال قناة", "فتح قناة", "مجاني", "مدفوع", "عمولة", "مُدار", "مفتوح", "زر واحد", "قنوات"] }),
  tab("channels", "جاهزية الربح", "monetization", "جاهزية الربح", "/monetization", TrendingUp, "finance", { keywords: ["مفاتيح الربح", "فتح", "مؤشرات", "تاريخ", "ترتيب", "اشتراك", "حصة"] }),
  tab("channels", "دخل السوق المفتوح", "market-settings", "تحقيق الدخل في السوق المفتوح", "/market-settings", Settings, "finance", { keywords: ["مرحلة", "اشتراك التجار", "حد شهري", "إنقاذ", "market.phase"] }),
  page("margin-report", "الهامش والشحن", "/financial/margins", Scale, "finance", { tab: "الهامش", keywords: ["الهامش المعروض والفعلي", "مورد مسعر", "ربح"] }),
  tab("margin-report", "الشحن", "shipping-estimates", "تقدير الشحن مقابل الفعلي", "/shipping-estimates", Truck, "finance", { keywords: ["شحن", "تقدير"] }),

  // التقارير والنمو
  page("metrics", "المؤشرات", "/metrics", TrendingUp, "reports", { tab: "الزيارات والصفقات", keywords: ["النجم الشمالي", "صفقات مؤكدة", "مستخدمون نشطون", "تتبع", "north star"] }),
  tab("metrics", "السوق المفتوح", "market-dashboard", "مؤشرات السوق المفتوح", "/market-dashboard", LineChart, "reports", { keywords: ["السوق المفتوح", "إحصائيات", "KPI"] }),
  tab("metrics", "النمو", "growth", "مؤشرات النمو", "/growth", TrendingUp, "reports", { keywords: ["نمو", "سرعة العروض", "تكلفة الطلب", "مصادر", "إعلانات", "growth"] }),
  tab("metrics", "المتجر", "analytics", "تحليلات المتجر", "/analytics", BarChart3, "reports", { keywords: ["إحصائيات", "تقارير", "مبيعات", "التحليلات"] }),
  page("seo", "بحث جوجل (SEO)", "/seo", Globe2, "reports", { keywords: ["seo", "جوجل", "كلمات", "صفحات", "search console", "ظهور", "ترتيب"] }),
  page("growth-qr", "ملصقات QR", "/growth-qr", QrCode, "reports", { keywords: ["qr", "ملصق", "كود", "حملة", "مصدر", "اعلان"] }),
  page("activity", "سجل النشاط", "/activity", History, "reports", { keywords: ["لوج", "سجل"] }),

  // محتوى الموقع
  page("banners", "البانرات", "/banners", Image, "content"),
  page("blogs", "المدونة", "/blogs", Newspaper, "content", { tab: "المقالات", keywords: ["مقالات"] }),
  tab("blogs", "التصنيفات", "blog-categories", "تصنيفات المقالات", "/blog-categories", FolderTree, "content"),
  page("fault-codes", "أكواد الأعطال", "/fault-codes", Cog, "content", { keywords: ["كود عطل", "اعطال", "كارت", "انفرتر", "error code", "fault", "سيو"] }),
  page("completed-projects", "مشاريع نفذناها", "/completed-projects", Building, "content", { tab: "المشاريع", keywords: ["أعمالنا"] }),
  tab("completed-projects", "أهم عملائنا", "showcase-clients", "أهم عملائنا", "/showcase-clients", BadgeCheck, "content", { keywords: ["عملاء", "شركاء", "لوجو"] }),
  page("projects", "قوائم المواد", "/projects", FolderKanban, "content", { tab: "مشاريع العملاء", keywords: ["المشاريع", "BOM"] }),
  tab("projects", "القوالب", "bom-patterns", "قوالب قوائم المواد", "/bom-patterns", ListTree, "content", { keywords: ["BOM", "بوم"] }),
  tab("projects", "التغطية", "bom-coverage", "تغطية قوائم المواد", "/bom-patterns/coverage", ShieldCheck, "content", { keywords: ["BOM"] }),

  // الإعدادات
  page("settings", "الإعدادات", "/settings", Settings, "system"),
  page("countries", "الدول والمحافظات", "/countries", Globe2, "system", { keywords: ["دولة", "السعودية", "تفعيل", "عملة", "المناطق", "محافظة"] }),
  page("pilot", "المرحلة التجريبية", "/pilot", FlaskConical, "system", { keywords: ["تجريبي", "pilot", "مناطق", "أقسام مخفية", "قائمة انتظار", "القاهرة الكبرى"] }),
  page("notifications", "الإشعارات", "/notifications", Bell, "system", { finance: true }),
  page("admins", "حسابات المسؤولين", "/admins", UserCog, "system", { superAdminOnly: true }),
  page("security", "الأمان والتحقق بخطوتين", "/security", ShieldCheck, "system", { keywords: ["2FA", "TOTP", "المصادقة", "رمز التحقق", "كلمة المرور", "أمان"] }),
  page("integrations", "الربط مع ERP", "/integrations", Plug, "system", { superAdminOnly: true, keywords: ["API", "مفتاح", "ويب هوك", "webhook", "نظام خارجي", "ربط", "تكامل"] }),
  page("danger-zone", "منطقة الخطر", "/danger-zone", Skull, "system", { superAdminOnly: true, keywords: ["حذف نهائي", "بقايا"] }),
  // Settings tabs (palette only)
  hidden("settings-contact", "التواصل والسوشيال", "/settings?tab=contact", MessageSquare, "system", { keywords: ["إعدادات"] }),
  hidden("settings-company", "بيانات الشركة", "/settings?tab=company", Building2, "system", { keywords: ["إعدادات"] }),
  hidden("settings-pricing", "العمولات والتسعير", "/settings?tab=pricing", TrendingUp, "system", { keywords: ["إعدادات", "هامش"] }),
  hidden("settings-deposits", "إعدادات العربون", "/settings?tab=deposits", Receipt, "system", { keywords: ["إعدادات"] }),
  hidden("settings-shipping", "الشحن", "/settings?tab=shipping", MapPin, "system", { keywords: ["إعدادات", "توصيل"] }),
  hidden("settings-services", "الخدمات", "/settings?tab=services", Wrench, "system", { keywords: ["إعدادات"] }),
  hidden("settings-tenders", "إعدادات المناقصات", "/settings?tab=tenders", Gavel, "system", { keywords: ["إعدادات", "رسوم", "مناقصة"] }),
  hidden("settings-used-market", "إعدادات سوق المستعمل", "/settings?tab=usedMarket", Recycle, "system", { keywords: ["إعدادات", "مستعمل", "قطع أمان"] }),
  hidden("settings-analytics", "إعدادات تتبّع الاستخدام", "/settings?tab=analytics", Settings, "system", { keywords: ["إعدادات", "تتبع", "احتفاظ"] }),
  hidden("settings-system", "إعدادات النظام", "/settings?tab=system", Cog, "system", { keywords: ["إعدادات"] }),
  hidden("settings-all", "كل الإعدادات (حسب المجال)", "/settings?tab=all", Settings, "system", { keywords: ["إعدادات", "مفاتيح الربح", "نسب", "حدود", "رسوم", "مدد", "settings"] }),
  hidden("geo-egypt", "محافظات مصر والإعدادات التجارية", "/countries/EG", MapPinned, "system", { keywords: ["محافظة", "منطقة", "عملة", "ضريبة", "طرق الدفع", "الهاتف"] }),
  // Quick actions (palette only)
  action("new-item", "صنف جديد", "/items/new", "store"),
  action("new-trader", "تاجر جديد", "/traders/new", "market", ["مورد"]),
  action("new-banner", "بانر جديد", "/banners/new", "content"),
  action("new-blog", "مقال جديد", "/blogs/new", "content"),
  action("new-bom-pattern", "قالب قائمة مواد جديد", "/bom-patterns/new", "content", ["BOM"]),
  action("new-cabin-manufacturer", "مصنع كبائن جديد", "/cabin-manufacturers/new", "cabins"),
  action("new-category", "تصنيف جديد", "/categories/new", "store"),
  action("new-brand", "علامة تجارية جديدة", "/brands/new", "store"),
];

/** FINANCE sees only the pages marked `finance`; ADMIN sees everything (super-admin pages aside). */
export function getNavItems(isSuperAdmin: boolean, role: StaffRole = "ADMIN"): NavItem[] {
  return NAV_ITEMS.filter((i) => (!i.superAdminOnly || isSuperAdmin) && (role === "ADMIN" || i.finance === true));
}

/** The menu entry a page belongs to: itself, or the entry it is a tab of. */
export const entryKeyOf = (item: NavItem): string => item.of ?? item.key;

/** The tab bar of a page: its menu entry and the pages beside it, on those pages only (never on a detail page). */
export function tabsFor(pathname: string, items: NavItem[]): NavItem[] {
  const here = items.find((i) => i.kind === "page" && i.placement !== "palette" && i.href === pathname);
  if (!here) return [];
  const entry = entryKeyOf(here);
  const tabs = items.filter((i) => i.kind === "page" && i.placement !== "palette" && entryKeyOf(i) === entry);
  return tabs.length > 1 ? tabs : [];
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
  // A page named like its group (الإعدادات) is not said twice.
  const crumbs: Crumb[] = group.label === active.label ? [] : [{ label: group.label }];
  const parent = active.of ? items.find((i) => i.key === active.of) : undefined;
  if (parent) crumbs.push({ label: parent.label, href: parent.href });
  const rest = pathname.slice(active.href.length).split("/").filter(Boolean);
  const tabParam = new URLSearchParams(search).get("tab");
  const tabItem = tabParam ? items.find((i) => i.href === `${active.href}?tab=${tabParam}`) : undefined;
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
