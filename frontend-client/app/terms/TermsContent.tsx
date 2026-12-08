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
  Store,
  RotateCcw,
  Scale,
  Landmark,
  Info,
  CalendarDays,
  Handshake,
  Star,
  Ban,
  ShieldAlert,
  Trash2,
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
      title: L("1. الحسابات", "1. Accounts"),
      paragraphs: [
        L(
          "تدخل إلى مونترا برقم هاتفك ورمز يصلك على واتساب (أو برسالة SMS)، أو بالبريد الإلكتروني وكلمة المرور لبعض حسابات الأعمال. يجب أن تكون قد بلغت 18 عاماً، وأن تكون بياناتك صحيحة، وأن يكون الرقم رقمك. أنت مسؤول عن كل ما يتم من خلال حسابك، فلا تشارك رمز الدخول مع أحد.",
          "You sign in with your phone number and a code sent on WhatsApp (or by SMS), or with email and password for some business accounts. You must be 18 or older, your details must be accurate, and the number must be yours. You are responsible for everything done through your account, so never share a sign-in code.",
        ),
      ],
    },
    {
      icon: Users,
      title: L("2. أدوار المستخدمين", "2. User roles"),
      paragraphs: [
        L(
          "تخدم المنصة: العميل (فني أو شركة أو مالك مبنى) الذي يطلب القطع ويشتري، والتاجر الذي يرسل عروض الأسعار ويبيع في المتجر، ومصنع الكبائن الذي يصنّع الكبائن حسب الطلب، والفني أو الشركة الذي يرسل عروض التركيب والصيانة والإصلاح. تُنشأ حسابات التجار والمصانع بعد مراجعة طلب انضمام، ويُوثَّق الفنيون والشركات قبل ظهورهم في الدليل.",
          "The platform serves the customer (a technician, company or building owner) who requests and buys parts, the trader who sends price offers and sells in the store, the cabin factory that builds cabins to order, and the technician or company that sends installation, maintenance and repair offers. Trader and factory accounts are created after a join application is reviewed, and technicians and companies are verified before appearing in the directory.",
        ),
      ],
    },
    {
      icon: Handshake,
      title: L("3. السوق المفتوح: مونترا منصة وسيطة فقط", "3. The open market: Montra is a venue only"),
      paragraphs: [
        L(
          "في السوق المفتوح ينشر العميل طلب قطعة، ويرسل التجار عروضهم، ثم يتواصل العميل مع التاجر الذي يختاره ويتفقان مباشرة. مونترا ليست طرفاً في هذه الصفقة: لا تبيع ولا تشتري ولا تستلم ثمناً ولا تشحن، ولا تضمن تنفيذ الاتفاق. الدفع والتسليم والضمان والإرجاع يتفق عليها الطرفان بينهما.",
          "In the open market a customer posts a part request, traders send offers, and the customer contacts the trader they choose and agrees with them directly. Montra is not a party to that deal: it does not sell, buy, collect payment or ship, and does not guarantee that the agreement is honoured. Payment, delivery, warranty and returns are agreed between the two parties.",
        ),
        L(
          "لا نضمن أن يصل عرض على كل طلب، ولا نضمن الأسعار أو توافر القطعة أو جودتها أو أصالتها أو صحة ما يذكره التاجر عنها. افحص القطعة وتحقق من التاجر قبل الدفع. استخدام السوق المفتوح مجاني للعملاء.",
          "We do not guarantee that every request receives an offer, and we do not guarantee prices, availability, quality, authenticity or the accuracy of what a trader says about a part. Inspect the part and check the trader before paying. The open market is free for customers.",
        ),
        L(
          "ضمان مونترا وسياسة الإرجاع أدناه تخص طلبات المتجر المدفوعة عبر المنصة فقط، ولا تشمل صفقات السوق المفتوح.",
          "The Montra Guarantee and the returns policy below cover store orders paid through the platform only, not open-market deals.",
        ),
      ],
    },
    {
      icon: Handshake,
      title: L("4. الفنيون والشركات والمناقصات والمستعمل والكبائن", "4. Technicians, companies, tenders, used market and cabins"),
      paragraphs: [
        L(
          "مونترا لا تركّب ولا تصيّن ولا تصلح المصاعد. الفنيون وشركات التركيب والصيانة الموثّقون في الدليل يرسلون عروضهم برسومهم، ويتفق العميل معهم مباشرة، وهم المسؤولون عن عملهم وضمانه. ينطبق الأمر نفسه على عقود المناقصات وعلى بيع المستعمل بين المستخدمين: الصفقة بين طرفيها، ومونترا ليست طرفاً فيها ولا تأخذ عليها رسوم خدمة.",
          "Montra does not install, maintain or repair elevators. Verified technicians and installation/maintenance companies in the directory send offers with their own fees and the customer agrees with them directly; they are responsible for their work and its warranty. The same applies to tender contracts and to used-market sales between users: the deal is between its two parties, and Montra is not a party and charges no service fee on it.",
        ),
        L(
          "في الكبائن المصنّعة حسب الطلب: يصنّعها المصنع ويشحنها، ويركّبها الفني الذي يختاره العميل. يُدفع عربون 40% عبر المنصة ويُحفظ في حساب ضمان حتى التسليم، ويُدفع الباقي (60%) نقداً للمصنع عند التسليم.",
          "For made-to-order cabins: the factory builds and ships them and the technician the customer chooses installs them. A 40% deposit is paid through the platform and held in escrow until delivery, and the remaining 60% is paid in cash to the factory on delivery.",
        ),
        L(
          "نوفّر لهذه الصفقات التوثيق والتقييمات وآليات الإبلاغ، دون ضمان الإرجاع أو الأصالة أو جودة التنفيذ.",
          "For these deals we provide verification, ratings and reporting tools, without guaranteeing returns, authenticity or quality of workmanship.",
        ),
      ],
    },
    {
      icon: ShoppingCart,
      title: L("5. طلبات المتجر والدفع", "5. Store orders and payment"),
      paragraphs: [
        L(
          "في الدول التي يتوفر فيها المتجر، يكون الدفع بتحويل بنكي أو إنستاباي إلى حساب مونترا، كاملاً أو بعربون بالنسبة المعروضة عند الطلب مع دفع الباقي عند الاستلام. يبقى الطلب محجوزاً حتى نتحقق من وصول التحويل، ويُلغى تلقائياً إن لم يصل خلال المدة المحددة.",
          "Where the store is available, payment is by bank transfer or InstaPay to Montra's account, in full or as a deposit at the percentage shown at checkout with the balance paid on delivery. An order stays on hold until we confirm the transfer, and is cancelled automatically if it does not arrive in time.",
        ),
        L(
          "السعر المعروض في المتجر هو سعر القطعة شاملاً أي رسوم للمنصة، ولا يشمل الشحن والضرائب إلا إذا ذُكر ذلك. قد نعدّل الأسعار دون أن يمس ذلك الطلبات المؤكدة.",
          "The store price is the part price including any platform fees, and excludes shipping and taxes unless stated. We may change prices without affecting confirmed orders.",
        ),
      ],
    },
    {
      icon: Store,
      title: L("6. التزامات التجار والمصانع", "6. Trader and factory obligations"),
      paragraphs: [
        L(
          "يلتزم التاجر بأن تكون عروضه صادقة: السعر بعملة دولة التسليم، والحالة (جديد أو مستعمل، وكالة أو بديل) والمنشأ والضمان ومدة التوريد كما هي فعلاً، وأن يلتزم بالسعر خلال مدة صلاحية العرض. ويلتزم في طلبات المتجر بالمواعيد وبالتعاون في الإرجاع، ولا يجوز له إتمام طلبات المتجر خارج المنصة.",
          "A trader's offers must be truthful: the price in the delivery country's currency, and the condition (new or used, genuine or alternative), origin, warranty and lead time as they really are; and the trader must honour the price while the offer is valid. For store orders the trader must meet deadlines and cooperate on returns, and may not complete store orders off the platform.",
        ),
        L(
          "يستخدم التاجر بيانات العميل التي تصله عند التواصل لمتابعة ذلك الطلب فقط، ولا يجوز له إضافتها إلى قوائم تسويقية أو مشاركتها.",
          "A trader may use the customer details received on contact only to follow up on that request, and may not add them to marketing lists or share them.",
        ),
      ],
    },
    {
      icon: Star,
      title: L("7. قواعد التقييم", "7. Rating rules"),
      paragraphs: [
        L(
          "يستطيع العميل تقييم التاجر بعد أن يتواصل معه بشأن عرض. يجب أن يعبّر التقييم عن تجربتك الحقيقية مع ذلك التاجر. يُمنع التقييم مقابل مال أو خصم، والتقييمات المزيفة أو المكررة، وتقييم التاجر لنفسه أو لمنافسه، والضغط على العميل لتغيير تقييمه. التقييمات آراء أصحابها وليست شهادة من مونترا، ويحق لنا حذف ما يخالف هذه القواعد.",
          "A customer can rate a trader after contacting them about an offer. A rating must reflect your real experience with that trader. Ratings in exchange for money or discounts, fake or duplicate ratings, traders rating themselves or competitors, and pressuring a customer to change a rating are prohibited. Ratings are their authors' opinions, not a certification by Montra, and we may remove any that break these rules.",
        ),
      ],
    },
    {
      icon: Ban,
      title: L("8. المحتوى الممنوع", "8. Prohibited content"),
      paragraphs: [
        L(
          "يجب أن تتعلق الصور والرسائل الصوتية والأوصاف والعروض بقطع المصاعد وخدماتها. يُمنع: المحتوى المخالف للقانون، وعرض قطع مقلدة على أنها أصلية أو قطع غير آمنة، ونشر بيانات شخص آخر، والمحتوى المسيء أو الذي يحض على الكراهية، والإعلانات والروابط والرسائل المزعجة، وانتحال صفة شخص أو جهة، وانتهاك حقوق الملكية الفكرية.",
          "Photos, voice notes, descriptions and offers must relate to elevator parts and services. Prohibited: unlawful content, counterfeit parts presented as genuine or unsafe parts, other people's personal data, offensive or hateful content, ads, links and spam, impersonating a person or organisation, and infringing intellectual property.",
        ),
      ],
    },
    {
      icon: ShieldAlert,
      title: L("9. الإشراف وإيقاف الحسابات", "9. Moderation and suspension"),
      paragraphs: [
        L(
          "يحق لمونترا مراجعة الطلبات والعروض والتقييمات وإخفاء أو حذف ما يخالف هذه الشروط، وتعليق أي حساب أو إغلاقه عند المخالفة أو الاحتيال أو إساءة الاستخدام، دون إشعار مسبق عند الضرورة. يمكنك الاعتراض على أي قرار عبر الدعم.",
          "Montra may review requests, offers and ratings, hide or remove anything that breaks these terms, and suspend or close an account for violations, fraud or abuse, without prior notice where necessary. You can contest any decision through support.",
        ),
      ],
    },
    {
      icon: RotateCcw,
      title: L("10. الإرجاع في طلبات المتجر", "10. Returns on store orders"),
      paragraphs: [
        L(
          "تخضع طلبات المتجر لضمان مونترا: الإرجاع أو الاستبدال خلال 14 يوماً من الاستلام، وضمان الأصالة، ووساطة المنصة في النزاعات.",
          "Store orders are covered by the Montra Guarantee: returns or exchanges within 14 days of delivery, an authenticity guarantee, and platform mediation in disputes.",
        ),
      ],
      link: { href: "/warranty", label: L("تفاصيل ضمان مونترا", "Montra Guarantee details") },
    },
    {
      icon: Scale,
      title: L("11. حدود المسؤولية", "11. Limitation of liability"),
      paragraphs: [
        L(
          "لا تتحمل مونترا أي مسؤولية عن صفقات السوق المفتوح أو عن أفعال التجار والعملاء أو أقوالهم. وتقتصر مسؤوليتنا في طلبات المتجر على قيمة الطلب محل النزاع، ولا نتحمل الأضرار غير المباشرة. لا نضمن عمل الخدمة دون انقطاع، مع بذلنا أقصى جهد لتكون مستقرة وآمنة. لا يمس ذلك أي حق لا يجوز التنازل عنه بموجب قوانين حماية المستهلك في دولتك.",
          "Montra bears no liability for open-market deals or for what traders and customers do or say. For store orders our liability is limited to the value of the disputed order, excluding indirect damages. We do not guarantee uninterrupted service, though we make every effort to keep it stable and secure. Nothing here limits rights you cannot waive under the consumer-protection laws of your country.",
        ),
      ],
    },
    {
      icon: Trash2,
      title: L("12. حذف الحساب", "12. Deleting your account"),
      paragraphs: [
        L(
          "يمكنك حذف حسابك في أي وقت من التطبيق أو الموقع. نحذف بياناتك الشخصية ونحتفظ بالسجلات المالية بعد إزالة هويتك منها كما توضح سياسة الخصوصية. قد يتأخر الحذف حتى تُنهى الطلبات المفتوحة أو يُسوّى رصيد المحفظة أو العمولة المستحقة.",
          "You can delete your account at any time from the app or the website. We delete your personal data and keep financial records with your identity removed, as the privacy policy explains. Deletion may have to wait until open orders are finished or a wallet balance or commission due is settled.",
        ),
      ],
      link: { href: "/account/delete", label: L("كيف تحذف حسابك", "How to delete your account") },
    },
    {
      icon: Landmark,
      title: L("13. القانون الواجب التطبيق", "13. Governing law"),
      paragraphs: [
        L(
          "تخضع هذه الشروط لقوانين جمهورية مصر العربية، وتختص المحاكم المصرية بالفصل في أي نزاع ينشأ عنها، مع مراعاة القواعد الآمرة في دولة إقامتك.",
          "These terms are governed by the laws of the Arab Republic of Egypt, and Egyptian courts have jurisdiction over any dispute arising from them, subject to the mandatory rules of your country of residence.",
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
              <FileText className="size-3.5" />
              {L("قانوني", "Legal")}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
              {L("شروط الاستخدام", "Terms of Use")}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "القواعد التي تنظّم استخدامك لمنصة مونترا. اقرأها بعناية قبل استخدام المنصة.",
                "The rules governing your use of Montra. Please read them carefully before using the platform."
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
