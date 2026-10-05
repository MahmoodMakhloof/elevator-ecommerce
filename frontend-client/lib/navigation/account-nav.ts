import type { L } from './site-nav'

export type AccountIconKey = 'overview' | 'orders' | 'projects' | 'designs' | 'services' | 'wallet' | 'favorites' | 'support' | 'profile'
export type AccountNavItem = { id: string; href: string; label: L; icon: AccountIconKey; tabs?: { href: string; label: L }[] }

export const ACCOUNT_NAV: AccountNavItem[] = [
  { id: 'overview', href: '/account', icon: 'overview', label: { ar: 'نظرة عامة', en: 'Overview' } },
  { id: 'orders', href: '/orders', icon: 'orders', label: { ar: 'طلباتي', en: 'My orders' }, tabs: [
    { href: '/orders', label: { ar: 'قطع غيار', en: 'Parts' } },
    { href: '/cabin-orders', label: { ar: 'كبائن', en: 'Cabins' } },
    { href: '/project-orders', label: { ar: 'مشاريع', en: 'Projects' } },
    { href: '/returns', label: { ar: 'مرتجعات', en: 'Returns' } },
  ] },
  { id: 'projects', href: '/projects', icon: 'projects', label: { ar: 'مشاريعي وعروض الأسعار', en: 'My projects & quotes' } },
  { id: 'designs', href: '/studio/designs', icon: 'designs', label: { ar: 'تصميماتي', en: 'My designs' } },
  { id: 'services', href: '/service-requests', icon: 'services', label: { ar: 'خدماتي', en: 'My services' }, tabs: [
    { href: '/service-requests', label: { ar: 'طلبات الخدمة', en: 'Service requests' } },
    { href: '/maintenance', label: { ar: 'عقود الصيانة', en: 'Maintenance contracts' } },
  ] },
  { id: 'wallet', href: '/wallet', icon: 'wallet', label: { ar: 'المحفظة والمكافآت', en: 'Wallet & rewards' }, tabs: [
    { href: '/wallet', label: { ar: 'المحفظة', en: 'Wallet' } },
    { href: '/rewards', label: { ar: 'المكافآت', en: 'Rewards' } },
  ] },
  { id: 'favorites', href: '/favorites', icon: 'favorites', label: { ar: 'المفضلة', en: 'Favorites' } },
  { id: 'support', href: '/support', icon: 'support', label: { ar: 'الدعم', en: 'Support' } },
  { id: 'profile', href: '/profile', icon: 'profile', label: { ar: 'الملف الشخصي', en: 'Profile' } },
]

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/')

export function activeAccountItem(pathname: string): AccountNavItem | undefined {
  return ACCOUNT_NAV.find((i) => under(pathname, i.href) || i.tabs?.some((t) => under(pathname, t.href)))
}

/** Focused flows and print views render without the hub chrome. */
const BARE = [/^\/projects\/new$/, /^\/returns\/new\//, /^\/support\/new$/, /\/invoice$/, /\/print$/]

export function shouldShowAccountShell(pathname: string, isAuthenticated: boolean): boolean {
  if (!isAuthenticated) return false
  return !BARE.some((r) => r.test(pathname))
}
