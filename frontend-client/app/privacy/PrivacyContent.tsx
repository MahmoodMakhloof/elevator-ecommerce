"use client";

import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { EditorialBody, EditorialSection } from "@/components/editorial/EditorialBody";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import {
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

interface PrivacySection {
  id: string;
  icon: LucideIcon;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export function PrivacyContent() {
  const { locale } = useI18n();
  const { contact } = useSiteConfig();
  const privacyEmail = contact.supportEmail || contact.email;
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const sections: PrivacySection[] = [
    {
      id: "privacy-data",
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
      id: "privacy-use",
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
      id: "privacy-sharing",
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
      id: "privacy-no-sale",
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
      id: "privacy-law",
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

  const contactTitle = L("٦. تواصل معنا", "6. Contact us");

  return (
    <>
      <PageHero
        variant="compact"
        eyebrow={L("الخصوصية", "Privacy")}
        title={L("سياسة الخصوصية", "Privacy Policy")}
        description={L(
          "بياناتك ملكك. هنا بنوضّح بشفافية إيه اللي بنجمعه، بنستخدمه في إيه، ومين بيشوفه.",
          "Your data belongs to you. Here we explain transparently what we collect, how we use it, and who sees it."
        )}
      />

      <Section>
        <EditorialBody
          toc={[
            ...sections.map((s) => ({ id: s.id, label: s.title })),
            { id: "privacy-contact", label: contactTitle },
          ]}
          tocLabel={L("المحتويات", "Contents")}
        >
          <p className="inline-flex items-center gap-1.5 text-small text-muted-foreground">
            <CalendarDays className="size-4" aria-hidden />
            {L("آخر تحديث: يونيو ٢٠٢٦", "Last updated: June 2026")}
          </p>

          <div className="mt-8 space-y-10">
            {sections.map((section) => (
              <EditorialSection key={section.id} id={section.id} icon={section.icon} title={section.title}>
                <div className="space-y-4">
                  {section.paragraphs.map((p, i) => (
                    <p key={i} className="text-body leading-relaxed text-foreground">
                      {p}
                    </p>
                  ))}
                </div>
                {section.bullets && (
                  <ul className="mt-4 space-y-3">
                    {section.bullets.map((item, i) => (
                      <li key={i} className="flex items-start gap-3 text-body leading-relaxed text-foreground">
                        <Check className="mt-1 size-4 shrink-0 text-success" aria-hidden />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </EditorialSection>
            ))}

            {/* Contact */}
            <EditorialSection id="privacy-contact" icon={Mail} title={contactTitle}>
              <p className="text-body leading-relaxed text-foreground">
                {L(
                  "لأي استفسار أو طلب يخص خصوصية بياناتك، راسلنا على البريد الإلكتروني:",
                  "For any inquiry or request regarding your data privacy, email us at:"
                )}
              </p>
              {privacyEmail ? (
                <a
                  href={`mailto:${privacyEmail}`}
                  className="mt-2 inline-flex min-h-11 items-center break-all text-body font-semibold text-primary hover:underline"
                  dir="ltr"
                >
                  {privacyEmail}
                </a>
              ) : null}
            </EditorialSection>
          </div>
        </EditorialBody>
      </Section>
    </>
  );
}
