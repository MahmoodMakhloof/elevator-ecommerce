"use client";

import Link from "next/link";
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
  Mail,
  CalendarDays,
  Check,
  Clock,
  Globe2,
  MessageCircle,
  ShieldCheck,
  Trash2,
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
  paragraphs?: string[];
  bullets?: string[];
  link?: { href: string; label: string };
}

export function PrivacyContent() {
  const { locale, dir } = useI18n();
  const { contact } = useSiteConfig();
  const privacyEmail = contact.supportEmail || contact.email;
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const sections: PrivacySection[] = [
    {
      icon: Globe2,
      title: L("1. من نحن ونطاق هذه السياسة", "1. Who we are and what this policy covers"),
      paragraphs: [
        L(
          "مونترا سوق لقطع غيار المصاعد يعمل في عدة دول عربية من خلال موقع montralift.com وتطبيقَي «مونترا» و«مونترا للأعمال» وبوابة التجار. تشرح هذه السياسة البيانات التي نجمعها عند استخدامك أيّاً منها، ولماذا نجمعها، ومع من نشاركها، وكيف تتحكم فيها.",
          "Montra is an elevator-parts marketplace operating in several Arab countries through montralift.com, the Montra and Montra Business apps, and the trader portal. This policy explains what data we collect when you use any of them, why, who we share it with, and how you control it.",
        ),
      ],
    },
    {
      icon: Database,
      title: L("2. البيانات التي نجمعها", "2. Data we collect"),
      paragraphs: [L("نجمع ما يلزم لتشغيل حسابك وطلباتك فقط:", "We collect only what is needed to run your account and your requests:")],
      bullets: [
        L("بيانات الحساب: الاسم، ورقم الهاتف الذي تدخل به، والبريد الإلكتروني إن وُجد، واللغة، والدولة.", "Account data: your name, the phone number you sign in with, your email if any, language and country."),
        L(
          "طلبات القطع: الصور والرسائل الصوتية والوصف والمواصفات التي تضيفها، ودولة التسليم ومنطقتها ومدينتها.",
          "Part requests: the photos, voice notes, description and specifications you add, and the delivery country, region and city.",
        ),
        L("طلبات المتجر: المنتجات، وعناوين الشحن، وإيصالات التحويل، وحالة التنفيذ.", "Store orders: products, shipping addresses, transfer receipts and fulfilment status."),
        L(
          "وثائق التوثيق (للفنيين والشركات): صور الهوية أو السجل التجاري أو ما يثبت المهنة.",
          "Verification documents (technicians and companies): photos of an ID, a commercial register or proof of profession.",
        ),
        L(
          "بيانات الجهاز: رمز الإشعارات (Push token) ونوع النظام، لإرسال الإشعارات إلى جهازك.",
          "Device data: your push-notification token and platform, to send notifications to your device.",
        ),
        L("التقييمات التي تكتبها للتجار، ورسائلك إلى الدعم أو إلى رقم واتساب مونترا.", "Ratings you write for traders, and your messages to support or to Montra's WhatsApp number."),
        L("سجلات تقنية لأغراض الأمان: عنوان IP، ونوع المتصفح أو التطبيق، وأوقات الدخول.", "Technical logs for security: IP address, browser or app type, and sign-in times."),
      ],
    },
    {
      icon: Target,
      title: L("3. أغراض استخدام البيانات", "3. How we use your data"),
      bullets: [
        L("إنشاء حسابك وتأمينه والتحقق من رقمك برمز دخول.", "Creating and securing your account and verifying your number with a sign-in code."),
        L("إيصال طلبك إلى التجار المناسبين في دولة التسليم وإبلاغك بالعروض.", "Sending your request to suitable traders in the delivery country and telling you about offers."),
        L("تنفيذ طلبات المتجر وتوصيلها ومعالجة الإرجاع.", "Fulfilling and delivering store orders and handling returns."),
        L("مراجعة طلبات التوثيق ومنع الاحتيال وإساءة الاستخدام.", "Reviewing verification applications and preventing fraud and abuse."),
        L("الرد على استفساراتك وتحسين المنصة.", "Answering your questions and improving the platform."),
      ],
      paragraphs: [
        L(
          "لا نستخدم بياناتك للإعلانات، ولا نتتبعك عبر تطبيقات أو مواقع أخرى.",
          "We do not use your data for advertising and do not track you across other apps or websites.",
        ),
      ],
    },
    {
      icon: MessageCircle,
      title: L("4. واتساب والرسائل النصية", "4. WhatsApp and SMS"),
      paragraphs: [
        L(
          "نرسل رموز الدخول والإشعارات (عرض جديد، طلب جديد للتاجر، طلب التقييم) عبر منصة WhatsApp Business التابعة لشركة Meta Platforms. لذلك تعالج Meta رقم هاتفك ومحتوى الرسالة وفق شروطها وسياسة خصوصيتها. لا نرسل رسائل واتساب غير ضرورية، ونراعي ساعات الهدوء (من 10 مساءً إلى 8 صباحاً بتوقيت دولة المستلم) في الإشعارات.",
          "We send sign-in codes and notifications (a new offer, a new request for a trader, a rating request) through Meta Platforms' WhatsApp Business Platform, so Meta processes your phone number and the message content under its own terms and privacy policy. We avoid unnecessary messages and respect quiet hours (10 pm to 8 am in the recipient's country) for notifications.",
        ),
        L(
          "إذا تعذّر وصول الرمز عبر واتساب أو طلبت إرساله برسالة SMS، نرسله عبر مزوّد رسائل نصية يتلقى رقمك ونص الرسالة فقط.",
          "If a code cannot be delivered on WhatsApp, or you ask for it by SMS, we send it through an SMS provider, which receives only your number and the message text.",
        ),
        L(
          "يمكنك إيقاف إشعارات واتساب الخاصة بالطلبات من إعدادات حسابك، وتبقى الإشعارات داخل التطبيق.",
          "You can turn off WhatsApp order notifications in your account settings; in-app notifications continue.",
        ),
      ],
    },
    {
      icon: Share2,
      title: L("5. مع من نشارك بياناتك", "5. Who we share your data with"),
      bullets: [
        L(
          "التجار في السوق المفتوح: يرى التاجر محتوى طلبك (الصور، الرسالة الصوتية، الوصف، المدينة) وشارة مختصرة عنك (فني أو شركة موثّقة، اسم الشركة الموثّقة، عدد طلباتك)، ولا يرى اسمك أو رقمك.",
          "Traders in the open market: a trader sees your request (photos, voice note, description, city) and a short badge about you (verified technician or company, the verified company name, how many requests you made), never your name or number.",
        ),
        L(
          "عند ضغطك «تواصل» على عرض: نُظهر لك رقم التاجر، ونسجّل أنك تواصلت معه، ونشارك اسمك ورقمك مع ذلك التاجر وحده ليتمكن من متابعة الصفقة معك.",
          "When you tap \"Contact\" on an offer: we show you the trader's number, record that you contacted them, and share your name and number with that trader only, so they can follow up on the deal.",
        ),
        L("المورّد المنفّذ لطلب المتجر: الاسم والهاتف وعنوان الشحن فقط.", "The supplier fulfilling a store order: name, phone and shipping address only."),
        L(
          "مزوّدو الخدمات الذين يشغّلون المنصة نيابةً عنا: الاستضافة السحابية، والتخزين السحابي للملفات (Cloudflare R2 أو خدمة متوافقة مع Amazon S3)، وMeta (واتساب)، ومزوّد الرسائل النصية، وخدمة إشعارات Expo مع Apple وGoogle لإيصال الإشعارات. يلتزم هؤلاء بمعالجة البيانات لأغراض الخدمة فقط.",
          "Service providers that run the platform on our behalf: cloud hosting, cloud file storage (Cloudflare R2 or an Amazon S3-compatible service), Meta (WhatsApp), the SMS provider, and Expo push with Apple and Google to deliver notifications. They process data only to provide the service.",
        ),
        L("الجهات المختصة إذا ألزمنا القانون أو أمر قضائي بذلك.", "Competent authorities when the law or a court order requires it."),
      ],
    },
    {
      icon: Ban,
      title: L("6. لا نبيع بياناتك", "6. We never sell your data"),
      paragraphs: [
        L(
          "لا تبيع مونترا بياناتك الشخصية ولا تؤجّرها ولا تتاجر بها مع أي طرف لأغراض تسويقية أو غيرها.",
          "Montra never sells, rents or trades your personal data with anyone, for marketing or any other purpose.",
        ),
      ],
    },
    {
      icon: ShieldCheck,
      title: L("7. وثائق التوثيق", "7. Verification documents"),
      paragraphs: [
        L(
          "تُحفظ وثائق التوثيق في مساحة تخزين خاصة غير عامة، ولا يطّلع عليها إلا أنت وموظفو مونترا المخوّلون بمراجعة الطلبات، عبر روابط مؤقتة. لا تُعرض على التجار؛ يرى التاجر الشارة فقط.",
          "Verification documents are stored in private, non-public storage and are seen only by you and the Montra staff authorised to review applications, through short-lived links. Traders never see them; they see the badge only.",
        ),
        L(
          "نحتفظ بها ما دام حسابك قائماً لإثبات التوثيق، وتُحذف هي وملفاتها عند حذف حسابك.",
          "We keep them while your account exists, as evidence for the badge; they and their files are deleted when you delete your account.",
        ),
      ],
    },
    {
      icon: Globe2,
      title: L("8. الدول ونقل البيانات", "8. Countries and data transfers"),
      paragraphs: [
        L(
          "تعمل مونترا في أكثر من دولة، وقد تُعالَج بياناتك أو تُخزَّن على خوادم خارج دولتك لدى مزوّدي الخدمة المذكورين. نطبق الضمانات المناسبة، ونلتزم بقوانين حماية البيانات السارية، ومنها قانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020 ونظام حماية البيانات الشخصية في المملكة العربية السعودية، بحسب الدولة التي تستخدم المنصة فيها.",
          "Montra operates in more than one country, and your data may be processed or stored on servers outside your country by the providers listed above. We apply appropriate safeguards and comply with the applicable data-protection laws, including Egypt's Personal Data Protection Law No. 151 of 2020 and Saudi Arabia's Personal Data Protection Law, depending on where you use the platform.",
        ),
      ],
    },
    {
      icon: Clock,
      title: L("9. مدة الاحتفاظ", "9. How long we keep data"),
      bullets: [
        L("بيانات الحساب: ما دام الحساب قائماً.", "Account data: while the account exists."),
        L("رموز الدخول: دقائق، ثم تنتهي صلاحيتها.", "Sign-in codes: minutes, then they expire."),
        L(
          "السجلات المالية (الطلبات والفواتير والمحفظة): المدة التي يفرضها القانون، عادةً حتى 5 سنوات، بعد إزالة اسمك ورقمك منها عند حذف الحساب.",
          "Financial records (orders, invoices, wallet): as long as the law requires, usually up to 5 years, with your name and number removed when you delete your account.",
        ),
        L("النسخ الاحتياطية: حتى 30 يوماً.", "Backups: up to 30 days."),
      ],
    },
    {
      icon: Trash2,
      title: L("10. حقوقك وحذف الحساب", "10. Your rights and account deletion"),
      paragraphs: [
        L(
          "يحق لك الاطلاع على بياناتك وتصحيحها وطلب نسخة منها والاعتراض على معالجتها. ويمكنك حذف حسابك في أي وقت من التطبيق (الحساب ← حذف الحساب) أو من صفحة الملف الشخصي على الموقع، دون الحاجة إلى مراسلتنا.",
          "You may access, correct and request a copy of your data, and object to its processing. You can delete your account at any time in the app (Account → Delete account) or from your profile on the website, without contacting us.",
        ),
      ],
      link: { href: "/account/delete", label: L("كيف يُحذف الحساب وما الذي نحتفظ به", "How deletion works and what we keep") },
    },
    {
      icon: Lock,
      title: L("11. الأمان والقُصّر", "11. Security and minors"),
      paragraphs: [
        L(
          "نحمي بياناتك بالتشفير أثناء النقل، وبرموز دخول قصيرة العمر وتحديد عدد المحاولات، وبصلاحيات وصول محدودة للموظفين. المنصة موجهة إلى من بلغوا 18 عاماً، ولا نجمع عن قصد بيانات من هم أصغر سناً.",
          "We protect your data with encryption in transit, short-lived sign-in codes with attempt limits, and restricted staff access. The platform is meant for people aged 18 or over, and we do not knowingly collect data from anyone younger.",
        ),
        L(
          "قد نحدّث هذه السياسة، وسنبلغك داخل التطبيق أو الموقع بأي تغيير جوهري قبل سريانه.",
          "We may update this policy and will tell you in the app or on the website before any material change takes effect.",
        ),
      ],
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden pb-20" dir={dir}>
      {/* HERO */}
      <section className="relative overflow-hidden bg-ink pb-20 pt-20 text-ink-foreground md:pb-24 md:pt-24">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-3 md:px-6">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <Badge variant="electric" className="bg-electric/15">
              <Lock className="size-3.5" />
              {L("الخصوصية", "Privacy")}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
              {L("سياسة الخصوصية", "Privacy Policy")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "بياناتك ملكك. نوضح هنا بشفافية ما نجمعه، ولماذا نستخدمه، ومن يطّلع عليه.",
                "Your data belongs to you. Here we explain transparently what we collect, how we use it, and who sees it."
              )}
            </p>
            <div className="flex justify-center">
              <Badge variant="outline" className="border-ink-foreground/25 px-3 py-1.5 text-ink-foreground/80">
                <CalendarDays className="size-3.5" />
                {L("آخر تحديث: 30 نوفمبر 2026", "Last updated: 30 November 2026")}
              </Badge>
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto mt-8 px-3 md:px-6">
        <div className="mx-auto max-w-3xl space-y-4">
          {sections.map((section, idx) => (
            <motion.div
              key={idx}
              {...fadeUp}
              transition={{ delay: 0.02 * idx, duration: 0.4, ease: "easeOut" }}
            >
              <Card>
                <CardContent className="p-4 sm:p-5">
                  <div className="mb-4 flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent">
                      <section.icon className="size-5 text-primary" />
                    </div>
                    <h2 className="text-lg font-semibold tracking-tight md:text-xl">
                      {section.title}
                    </h2>
                  </div>
                  <div className="space-y-3">
                    {section.paragraphs?.map((p, i) => (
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
            <Card className="border-primary/20 bg-accent">
              <CardContent className="flex flex-col items-center gap-3 p-4 text-center sm:p-5">
                <div className="flex size-11 items-center justify-center rounded-lg bg-card">
                  <Mail className="size-5 text-primary" />
                </div>
                <h2 className="text-lg font-semibold tracking-tight">
                  {L("12. تواصل معنا", "12. Contact us")}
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
