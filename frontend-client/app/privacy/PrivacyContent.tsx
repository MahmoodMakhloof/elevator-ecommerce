"use client";

import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import {
  Lock,
  Database,
  Target,
  Share2,
  Ban,
  Landmark,
  Mail,
  CalendarDays,
  Check,
  type LucideIcon,
} from "lucide-react";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

interface PrivacySection {
  icon: LucideIcon;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export function PrivacyContent() {
  const { locale, dir } = useI18n();
  const { contact } = useSiteConfig();
  const privacyEmail = contact.supportEmail || contact.email;
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const sections: PrivacySection[] = [
    {
      icon: Database,
      title: L("١. البيانات اللي بنجمعها", "1. Data we collect"),
      paragraphs: [
        L(
          "بنجمع البيانات الضرورية لتشغيل حسابك وتنفيذ طلباتك فقط:",
          "We collect only the data necessary to operate your account and fulfil your orders:"
        ),
      ],
      bullets: [
        L("بيانات الحساب: الاسم، رقم الهاتف، البريد الإلكتروني.", "Account data: name, phone number, email address."),
        L("بيانات الطلبات: المنتجات المطلوبة، تاريخ وقيمة كل طلب، وحالة التنفيذ.", "Order data: products ordered, date and value of each order, and fulfilment status."),
        L("عناوين الشحن: العنوان، المدينة، المحافظة، وأي تفاصيل توصيل تضيفها.", "Shipping addresses: street address, city, governorate, and any delivery details you add."),
      ],
    },
    {
      icon: Target,
      title: L("٢. أغراض استخدام البيانات", "2. How we use your data"),
      paragraphs: [
        L(
          "بنستخدم بياناتك حصرياً في الأغراض التالية:",
          "We use your data exclusively for the following purposes:"
        ),
      ],
      bullets: [
        L("إنشاء حسابك وإدارته وتأمينه.", "Creating, managing, and securing your account."),
        L("تنفيذ طلباتك وتوصيلها والتواصل معك بخصوصها.", "Fulfilling and delivering your orders and contacting you about them."),
        L("معالجة طلبات الإرجاع والنزاعات ضمن ضمان مونترا.", "Processing returns and disputes under the Montra Guarantee."),
        L("تحسين تجربة استخدام المنصّة وخدمة العملاء.", "Improving the platform experience and customer service."),
      ],
    },
    {
      icon: Share2,
      title: L("٣. مشاركة البيانات", "3. Data sharing"),
      paragraphs: [
        L(
          "بنشارك بياناتك مع المورّد المنفّذ لطلبك فقط، وفي أضيق الحدود: تفاصيل التوصيل الضرورية لتسليم الطلب (الاسم، رقم الهاتف، عنوان الشحن). المورّد لا يحصل على أي بيانات أخرى عنك.",
          "We share your data only with the supplier fulfilling your order, and only to the minimum extent necessary: the delivery details required to hand over the order (name, phone number, shipping address). The supplier receives no other data about you."
        ),
        L(
          "قد نُفصح عن بيانات إذا ألزمنا القانون بذلك أو بناءً على طلب من جهة قضائية مختصة.",
          "We may disclose data if required by law or upon request from a competent judicial authority."
        ),
      ],
    },
    {
      icon: Ban,
      title: L("٤. لا نبيع بياناتك", "4. We never sell your data"),
      paragraphs: [
        L(
          "مونترا لا تبيع ولا تؤجّر ولا تتاجر ببياناتك الشخصية لأي طرف ثالث لأغراض تسويقية أو غيرها — نهائياً.",
          "Montra never sells, rents, or trades your personal data to any third party for marketing or any other purposes — full stop."
        ),
      ],
    },
    {
      icon: Landmark,
      title: L(
        "٥. الالتزام بقانون حماية البيانات المصري",
        "5. Egyptian data protection law compliance"
      ),
      paragraphs: [
        L(
          "نلتزم بأحكام قانون حماية البيانات الشخصية المصري رقم ١٥١ لسنة ٢٠٢٠، بما في ذلك معالجة بياناتك بشكل مشروع وعادل، وتأمينها ضد الفقد أو الوصول غير المصرح به، واحترام حقوقك في الاطلاع على بياناتك وتصحيحها وطلب حذفها.",
          "We comply with Egypt's Personal Data Protection Law No. 151 of 2020, including processing your data lawfully and fairly, securing it against loss or unauthorised access, and respecting your rights to access, correct, and request deletion of your data."
        ),
        L(
          "تقدر في أي وقت تطلب نسخة من بياناتك أو تعديلها أو حذف حسابك من خلال إعدادات الحساب أو بالتواصل معنا.",
          "You can request a copy of your data, amend it, or delete your account at any time through your account settings or by contacting us."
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
              <Lock className="size-3.5" />
              {L("الخصوصية", "Privacy")}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
              {L("سياسة الخصوصية", "Privacy Policy")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "بياناتك ملكك. هنا بنوضّح بشفافية إيه اللي بنجمعه، بنستخدمه في إيه، ومين بيشوفه.",
                "Your data belongs to you. Here we explain transparently what we collect, how we use it, and who sees it."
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
                  {section.bullets && (
                    <ul className="mt-4 space-y-2.5">
                      {section.bullets.map((item, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-3 text-sm leading-relaxed text-muted-foreground"
                        >
                          <Check className="mt-0.5 size-4 shrink-0 text-success" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}

          {/* Contact */}
          <motion.div {...fadeUp}>
            <Card className="border-primary/20 bg-accent">
              <CardContent className="flex flex-col items-center gap-3 p-6 text-center sm:p-8">
                <div className="flex size-11 items-center justify-center rounded-lg bg-card">
                  <Mail className="size-5 text-primary" />
                </div>
                <h2 className="text-lg font-semibold tracking-tight">
                  {L("٦. تواصل معنا", "6. Contact us")}
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  {L(
                    "لأي استفسار أو طلب يخص خصوصية بياناتك، راسلنا على البريد الإلكتروني:",
                    "For any inquiry or request regarding your data privacy, email us at:"
                  )}
                </p>
                {privacyEmail ? (
                  <a
                    href={`mailto:${privacyEmail}`}
                    className="font-semibold text-primary hover:underline"
                    dir="ltr"
                  >
                    {privacyEmail}
                  </a>
                ) : null}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
