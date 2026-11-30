/** OWNER: foundation (root/tab layouts, mode gate). */
import type { Messages } from '@montra/core';

export const nav = {
  tabs: {
    market: 'طلبات القطع',
    orders: 'الطلبات',
    products: 'منتجاتي',
    finance: 'الحسابات',
    more: 'المزيد',
    cabinOrders: 'طلبات الكباين',
    catalog: 'كتالوج الكباين',
  },
  notFound: {
    title: 'الصفحة غير موجودة',
    message: 'ربما تغيّر الرابط أو حُذفت الصفحة.',
    goHome: 'العودة إلى الرئيسية',
  },
  unsupported: {
    title: 'هذا التطبيق للتجار والمصانع والفنيين الموثّقين',
    message: 'حسابك حساب عميل. لطلب القطع ومتابعة العروض استخدم تطبيق مونترا. إن كنت فنيًا أو شركة تركيب وصيانة، وثّق حسابك من تطبيق مونترا، وبعد الموافقة تدخل هنا إلى وضع «خدمات».',
    openCustomerApp: 'فتح تطبيق مونترا',
    useAnotherAccount: 'الدخول بحساب آخر',
  },
  signIn: {
    title: 'مونترا للأعمال',
    subtitle: 'للتجار ومصانع الكباين. ادخل برقم الهاتف المسجّل في حسابك.',
    emailAccountHint: 'حسابك مسجّل بالبريد الإلكتروني فقط؟ تواصل مع دعم مونترا لإضافة رقم هاتفك إلى الحساب، ثم ادخل به هنا.',
  },
  loadProfileFailed: 'تعذّر تحميل بيانات حسابك.',
} satisfies Messages;
