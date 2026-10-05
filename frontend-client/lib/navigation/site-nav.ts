// lib/navigation/site-nav.ts — the ONLY place the storefront's navigation is defined (spec §3).
export type L = { ar: string; en: string }
export type IconKey = 'parts' | 'install' | 'maintenance' | 'cabin' | 'project' | 'calculator' | 'gallery' | 'guide' | 'blog' | 'brand' | 'price' | 'howto' | 'help' | 'about' | 'warranty' | 'rewards' | 'terms' | 'privacy'
export type NavLink = { href: string; label: L; description?: L; icon: IconKey }
export type NavGroup = { id: 'parts' | 'install' | 'maintenance' | 'studio' | 'business' | 'knowledge'; label: L; href: string; links: NavLink[] }

export const pick = (l: L, locale: string) => (locale === 'ar' ? l.ar : l.en)

export const PRIMARY_CTA = { href: '/services/book' as const, label: { ar: 'احجز معاينة', en: 'Book an inspection' } }

export const MAIN_NAV: NavGroup[] = [
  { id: 'parts', label: { ar: 'قطع الغيار', en: 'Spare parts' }, href: '/categories', links: [
    { href: '/categories', icon: 'parts', label: { ar: 'كل الفئات', en: 'All categories' } },
    { href: '/brands', icon: 'brand', label: { ar: 'الماركات', en: 'Brands' } },
    { href: '/prices', icon: 'price', label: { ar: 'أسعار قطع الغيار', en: 'Spare-part prices' } },
  ] },
  { id: 'install', label: { ar: 'تركيب مصعد', en: 'New elevator' }, href: '/services/installation', links: [
    { href: '/services/installation', icon: 'install', label: { ar: 'تركيب مصعد جديد', en: 'New elevator installation' }, description: { ar: 'من المعاينة للتشغيل بضمان مكتوب', en: 'Survey to handover, written warranty' } },
    { href: '/elevator-price-calculator', icon: 'calculator', label: { ar: 'حاسبة سعر المصعد', en: 'Elevator price calculator' }, description: { ar: 'اعرف التكلفة في دقيقة', en: 'Know the cost in a minute' } },
    { href: '/projects-gallery', icon: 'gallery', label: { ar: 'مشاريع نفذناها', en: 'Completed projects' } },
  ] },
  { id: 'maintenance', label: { ar: 'الصيانة', en: 'Maintenance' }, href: '/services/maintenance', links: [
    { href: '/services/book?type=REPAIR', icon: 'maintenance', label: { ar: 'إصلاح عطل الآن', en: 'Fix a breakdown now' }, description: { ar: 'فني يوصلك بسرعة', en: 'A technician comes to you' } },
    { href: '/services/maintenance', icon: 'maintenance', label: { ar: 'عقود الصيانة الشهرية', en: 'Monthly maintenance contracts' } },
    { href: '/guides', icon: 'guide', label: { ar: 'أدلة الصيانة', en: 'Maintenance guides' } },
  ] },
  { id: 'studio', label: { ar: 'استوديو الكبائن', en: 'Cabin Studio' }, href: '/studio', links: [] },
  { id: 'business', label: { ar: 'للشركات والمقاولين', en: 'For contractors' }, href: '/projects/new', links: [
    { href: '/projects/new', icon: 'project', label: { ar: 'طلب عرض سعر لمشروع', en: 'Request a project quote' }, description: { ar: 'ارفع قائمة المواد واستلم عرض واحد', en: 'Upload your BOM, get one quote' } },
    { href: '/how-it-works', icon: 'howto', label: { ar: 'كيف يعمل مونترا', en: 'How Montra works' } },
  ] },
  { id: 'knowledge', label: { ar: 'المعرفة', en: 'Knowledge' }, href: '/guides', links: [
    { href: '/guides', icon: 'guide', label: { ar: 'الأدلة', en: 'Guides' } },
    { href: '/blog', icon: 'blog', label: { ar: 'المدونة', en: 'Blog' } },
  ] },
]

export const INTENT_TILES: NavLink[] = [
  { href: '/categories', icon: 'parts', label: { ar: 'قطع غيار', en: 'Spare parts' } },
  { href: '/services/installation', icon: 'install', label: { ar: 'تركيب مصعد', en: 'New elevator' } },
  { href: '/services/maintenance', icon: 'maintenance', label: { ar: 'صيانة وإصلاح', en: 'Maintenance' } },
  { href: '/studio', icon: 'cabin', label: { ar: 'تصميم كابينة', en: 'Design a cabin' } },
  { href: '/projects/new', icon: 'project', label: { ar: 'عرض سعر مشروع', en: 'Project quote' } },
]

export const UTILITY_LINKS: NavLink[] = [
  { href: '/help', icon: 'help', label: { ar: 'مركز المساعدة', en: 'Help center' } },
  { href: '/about', icon: 'about', label: { ar: 'من نحن', en: 'About us' } },
]

export const FOOTER_TAGLINE: L = {
  ar: 'مونترا — كل ما يحتاجه مصعدك، من التركيب للصيانة لقطع الغيار.',
  en: 'Montra — everything your elevator needs, from installation to maintenance to spare parts.',
}

export const FOOTER_COLUMNS: { title: L; links: NavLink[] }[] = [
  { title: { ar: 'الخدمات', en: 'Services' }, links: [
    { href: '/services', icon: 'install', label: { ar: 'كل الخدمات', en: 'All services' } },
    { href: '/services/installation', icon: 'install', label: { ar: 'تركيب مصعد جديد', en: 'New installation' } },
    { href: '/services/maintenance', icon: 'maintenance', label: { ar: 'عقود الصيانة', en: 'Maintenance contracts' } },
    { href: '/studio', icon: 'cabin', label: { ar: 'استوديو الكبائن', en: 'Cabin Studio' } },
    { href: '/elevator-price-calculator', icon: 'calculator', label: { ar: 'حاسبة سعر المصعد', en: 'Price calculator' } },
    { href: '/projects/new', icon: 'project', label: { ar: 'عرض سعر لمشروع', en: 'Project quote' } },
  ] },
  { title: { ar: 'قطع الغيار', en: 'Spare parts' }, links: [
    { href: '/categories', icon: 'parts', label: { ar: 'كل الفئات', en: 'All categories' } },
    { href: '/items', icon: 'parts', label: { ar: 'كل القطع', en: 'All parts' } },
    { href: '/brands', icon: 'brand', label: { ar: 'الماركات', en: 'Brands' } },
    { href: '/prices', icon: 'price', label: { ar: 'أسعار قطع الغيار', en: 'Part prices' } },
  ] },
  { title: { ar: 'الشركة', en: 'Company' }, links: [
    { href: '/about', icon: 'about', label: { ar: 'من نحن', en: 'About us' } },
    { href: '/how-it-works', icon: 'howto', label: { ar: 'كيف يعمل مونترا', en: 'How it works' } },
    { href: '/projects-gallery', icon: 'gallery', label: { ar: 'مشاريع نفذناها', en: 'Completed projects' } },
    { href: '/guides', icon: 'guide', label: { ar: 'الأدلة', en: 'Guides' } },
    { href: '/blog', icon: 'blog', label: { ar: 'المدونة', en: 'Blog' } },
  ] },
  { title: { ar: 'المساعدة والسياسات', en: 'Help & policies' }, links: [
    { href: '/help', icon: 'help', label: { ar: 'مركز المساعدة', en: 'Help center' } },
    { href: '/warranty', icon: 'warranty', label: { ar: 'ضمان مونترا', en: 'Montra warranty' } },
    { href: '/rewards', icon: 'rewards', label: { ar: 'المكافآت', en: 'Rewards' } },
    { href: '/terms', icon: 'terms', label: { ar: 'شروط الاستخدام', en: 'Terms of use' } },
    { href: '/privacy', icon: 'privacy', label: { ar: 'سياسة الخصوصية', en: 'Privacy policy' } },
  ] },
]
