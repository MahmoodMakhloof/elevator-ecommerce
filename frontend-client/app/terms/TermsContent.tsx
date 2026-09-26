"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import {
  FileText,
  UserCircle2,
  Users,
  ShoppingCart,
  Wallet,
  Store,
  RotateCcw,
  Scale,
  Landmark,
  Info,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";

interface TermsSection {
  icon: LucideIcon;
  title: string;
  paragraphs: string[];
  link?: { href: string; label: string };
}

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

export function TermsContent() {
  const { locale, dir } = useI18n();
  const { contact } = useSiteConfig();
  const termsEmail = contact.supportEmail || contact.email;
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const sections: TermsSection[] = [
    {
      icon: UserCircle2,
      title: L("١. الحسابات", "1. Accounts"),
      paragraphs: [
        L(
          "لاستخدام خدمات المنصّة لازم تنشئ حساب ببيانات صحيحة ومحدّثة (الاسم، رقم الهاتف، البريد الإلكتروني). أنت المسؤول الوحيد عن سرية بيانات الدخول الخاصة بك وعن أي نشاط يتم من خلال حسابك.",
          "To use the platform's services you must create an account with accurate, up-to-date information (name, phone number, email). You are solely responsible for keeping your login credentials confidential and for any activity carried out through your account."
        ),
        L(
          "يحق لمونترا تعليق أو إغلاق أي حساب يخالف هذه الشروط أو يُستخدم بشكل احتيالي أو مسيء.",
          "Montra reserves the right to suspend or close any account that violates these terms or is used fraudulently or abusively."
        ),
      ],
    },
    {
      icon: Users,
      title: L("٢. أدوار المستخدمين", "2. User roles"),
      paragraphs: [
        L(
          "المنصّة بتخدم ثلاث فئات: العميل (المشتري) اللي بيطلب قطع الغيار والمنتجات، المورّد اللي بيعرض المنتجات وينفّذ الطلبات، والمصنّع اللي بيوفّر منتجاته من خلال الموردين المعتمدين. كل فئة ليها صلاحيات والتزامات مختلفة موضّحة في هذه الشروط.",
          "The platform serves three roles: the customer (buyer) who orders spare parts and products, the supplier who lists products and fulfils orders, and the manufacturer who provides products through certified suppliers. Each role has different permissions and obligations described in these terms."
        ),
      ],
    },
    {
      icon: ShoppingCart,
      title: L("٣. الطلبات والدفع", "3. Ordering & payment"),
      paragraphs: [
        L(
          "الدفع على المنصّة بيكون بتحويل بنكي أو إنستاباي على حساب مونترا. تقدر تحوّل كامل قيمة الطلب، أو — لو المنصّة مفعّلة الدفع بعربون — تحوّل عربون بالنسبة المعروضة وقت الطلب وتدفع الباقي كاش عند الاستلام.",
          "Payment is by bank transfer or InstaPay to Montra's account. You can transfer the full order value or — when the platform offers deposits — a deposit at the percentage shown at checkout, paying the balance in cash on delivery."
        ),
        L(
          "الطلب بيفضل محجوز لحد ما نراجع إيصال التحويل ونتأكد إن المبلغ وصل، وبعدها بيتأكد ويبدأ التنفيذ. لو التحويل موصلش خلال المدة المحددة، الطلب بيتلغى تلقائياً.",
          "An order stays on hold until we verify the transfer receipt and confirm the money arrived; it is then confirmed and fulfilment starts. If the transfer doesn't arrive within the stated window, the order is cancelled automatically."
        ),
        L(
          "بمجرد تأكيد الطلب، تلتزم باستلامه ودفع أي مبلغ متبقي عند الوصول، ما لم تقم بإلغائه وفقاً لسياسة الإلغاء قبل الشحن.",
          "Once an order is confirmed, you commit to receiving it and paying any remaining balance on arrival, unless you cancel it in accordance with the cancellation policy before shipping."
        ),
      ],
    },
    {
      icon: Wallet,
      title: L("٤. الأسعار ورسوم المنصّة", "4. Prices & platform fee"),
      paragraphs: [
        L(
          "الأسعار المعروضة على المنصّة شاملة رسوم خدمة المنصّة. السعر اللي بتشوفه هو السعر اللي بتدفعه (ما عدا مصاريف الشحن والضرائب لو موضّح أنها غير مشمولة).",
          "Prices displayed on the platform include the platform service fee. The price you see is the price you pay (excluding shipping costs and taxes where indicated as not included)."
        ),
        L(
          "يحق للمنصّة تعديل الأسعار والرسوم في أي وقت، على ألا يؤثر التعديل على الطلبات المؤكدة مسبقاً.",
          "The platform may adjust prices and fees at any time, provided changes do not affect previously confirmed orders."
        ),
      ],
    },
    {
      icon: Store,
      title: L("٥. التزامات الموردين", "5. Supplier obligations"),
      paragraphs: [
        L(
          "يلتزم المورّد بعرض منتجات أصلية مطابقة للوصف والمواصفات المعلنة، وبتنفيذ الطلبات في المواعيد المتفق عليها، وبالتعاون الكامل مع المنصّة في معالجة طلبات الإرجاع والنزاعات.",
          "Suppliers commit to listing genuine products matching the published description and specifications, fulfilling orders within agreed timelines, and cooperating fully with the platform in handling returns and disputes."
        ),
        L(
          "أي محاولة من المورّد لإتمام صفقات خارج المنصّة مع عملاء المنصّة تُعد مخالفة جسيمة قد تؤدي إلى إيقاف حسابه نهائياً.",
          "Any attempt by a supplier to complete deals off-platform with platform customers is a serious violation that may lead to permanent account suspension."
        ),
      ],
    },
    {
      icon: RotateCcw,
      title: L("٦. سياسة الإرجاع", "6. Returns policy"),
      paragraphs: [
        L(
          "تخضع كل الطلبات اللي بتتم من خلال المنصّة لضمان مونترا: إرجاع واستبدال خلال ١٤ يوم من الاستلام، ضمان الأصالة، ووساطة المنصّة في النزاعات. الضمان ساري على الطلبات اللي بتتم من خلال المنصّة بس — أي تعامل خارجها لا تتحمل المنصّة أي مسؤولية عنه.",
          "All orders placed through the platform are covered by the Montra Guarantee: returns and exchanges within 14 days of delivery, an authenticity guarantee, and platform mediation in disputes. The guarantee applies only to orders placed through the platform — the platform bears no responsibility for any off-platform dealings."
        ),
      ],
      link: { href: "/warranty", label: L("اقرأ تفاصيل ضمان مونترا", "Read the Montra Guarantee details") },
    },
    {
      icon: Scale,
      title: L("٧. حدود المسؤولية", "7. Liability limits"),
      paragraphs: [
        L(
          "مونترا منصّة وسيطة بتربط بين العملاء والموردين. مسؤوليتنا تجاهك محدودة بقيمة الطلب محل النزاع، ولا نتحمل أي مسؤولية عن أضرار غير مباشرة أو تبعية، أو عن أي تعاملات تمت خارج المنصّة.",
          "Montra is an intermediary platform connecting customers and suppliers. Our liability towards you is limited to the value of the disputed order, and we accept no liability for indirect or consequential damages, or for any dealings made outside the platform."
        ),
        L(
          "لا تضمن المنصّة توافر منتج معين أو استمرارية الخدمة بدون انقطاع، مع التزامنا ببذل أقصى جهد لتقديم خدمة مستقرة وآمنة.",
          "The platform does not guarantee the availability of a specific product or uninterrupted service, while we commit to making every effort to provide a stable, secure service."
        ),
      ],
    },
    {
      icon: Landmark,
      title: L("٨. القانون الواجب التطبيق", "8. Governing law"),
      paragraphs: [
        L(
          "تخضع هذه الشروط وتُفسَّر وفقاً لقوانين جمهورية مصر العربية، وتختص المحاكم المصرية بالفصل في أي نزاع ينشأ عنها.",
          "These terms are governed by and construed in accordance with the laws of the Arab Republic of Egypt, and Egyptian courts have exclusive jurisdiction over any dispute arising from them."
        ),
      ],
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden pb-20" dir={dir}>
      {/* HERO */}
      <section className="relative overflow-hidden bg-ink pb-20 pt-20 text-ink-foreground md:pb-24 md:pt-24">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-4 md:px-6">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <Badge variant="electric" className="bg-electric/15">
              <FileText className="size-3.5" />
              {L("قانوني", "Legal")}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
              {L("شروط الاستخدام", "Terms of Use")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "القواعد اللي بتنظّم استخدامك لمنصّة مونترا ماركت بليس — اقراها كويس قبل ما تستخدم المنصّة.",
                "The rules governing your use of Montra Marketplace — please read them carefully before using the platform."
              )}
            </p>
            <div className="flex justify-center">
              <Badge variant="outline" className="border-ink-foreground/25 px-3 py-1.5 text-ink-foreground/80">
                <CalendarDays className="size-3.5" />
                {L("آخر تحديث: يونيو ٢٠٢٦", "Last updated: June 2026")}
              </Badge>
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto mt-12 px-4 md:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Acceptance note */}
          <motion.div {...fadeUp}>
            <div className="flex items-start gap-3 rounded-xl bg-info-soft px-4 py-3.5 text-sm text-info">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span className="leading-relaxed">
                {L(
                  "استمرارك في استخدام المنصّة يعني موافقتك الكاملة على هذه الشروط وأي تحديثات لاحقة عليها.",
                  "Your continued use of the platform constitutes full acceptance of these terms and any subsequent updates to them."
                )}
              </span>
            </div>
          </motion.div>

          {/* Sections */}
          {sections.map((section, idx) => (
            <motion.div
              key={idx}
              {...fadeUp}
              transition={{ delay: 0.02 * idx, duration: 0.4, ease: "easeOut" }}
            >
              <Card>
                <CardContent className="p-6 sm:p-8">
                  <div className="mb-4 flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent">
                      <section.icon className="size-5 text-primary" />
                    </div>
                    <h2 className="text-lg font-semibold tracking-tight md:text-xl">
                      {section.title}
                    </h2>
                  </div>
                  <div className="space-y-3">
                    {section.paragraphs.map((p, i) => (
                      <p key={i} className="text-sm leading-relaxed text-muted-foreground">
                        {p}
                      </p>
                    ))}
                  </div>
                  {section.link && (
                    <Link
                      href={section.link.href}
                      className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
                    >
                      {section.link.label}
                    </Link>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}

          {/* Contact */}
          <motion.div {...fadeUp}>
            <p className="pt-2 text-center text-sm text-muted-foreground">
              {L("لأي استفسار عن هذه الشروط تواصل معنا على", "For any questions about these terms, contact us at")}{" "}
              {termsEmail ? (
                <a href={`mailto:${termsEmail}`} className="font-semibold text-primary hover:underline" dir="ltr">
                  {termsEmail}
                </a>
              ) : null}
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
