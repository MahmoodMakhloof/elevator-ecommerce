"use client";

import Link from "next/link";
import { MessageCircle, Phone, Ticket } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/media";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { whatsappHref } from "@/lib/site-config";

type Faq = { q: string; a: React.ReactNode };
type Group = { title: string; items: Faq[] };

const linkClass = "inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline";

export function HelpContent() {
  const { locale } = useI18n();
  const { contact } = useSiteConfig();
  const ar = locale === "ar";

  const phone = contact.phonePrimary;
  const wa = whatsappHref(
    contact.whatsapp,
    ar ? "السلام عليكم، محتاج مساعدة من مونترا." : "Hello, I need help from Montra.",
  );

  const groups: Group[] = [
    {
      title: ar ? "الطلب والدفع" : "Orders & payment",
      items: [
        {
          q: ar ? "إزاي أدفع تمن الطلب؟" : "How do I pay for my order?",
          a: ar
            ? "كل طلب بيتأكد بتحويل بنكي أو إنستاباي لمونترا، يا إما دفع كامل يا إما دفعة مقدمة (لما تكون متاحة). مفيش طلب بيتشحن من غير تحويل مؤكد."
            : "Every order is confirmed by a bank transfer or InstaPay to Montra, either full payment or a deposit (when available). No order ships without a confirmed transfer.",
        },
        {
          q: ar ? "هدفع الباقي إمتى لو دفعت دفعة مقدمة؟" : "When do I pay the balance if I pay a deposit?",
          a: ar
            ? "مع الدفعة المقدمة، الباقي بتدفعه عند التسليم."
            : "With a deposit, the balance is paid on delivery.",
        },
        {
          q: ar ? "ينفع الطلب يتشحن قبل التحويل؟" : "Can an order ship before the transfer?",
          a: ar
            ? "لأ، مفيش طلب بيتشحن من غير تحويل بنكي مؤكد، سواء دفع كامل أو دفعة مقدمة."
            : "No. No order ships without a confirmed bank transfer, whether full payment or a deposit.",
        },
      ],
    },
    {
      title: ar ? "الشحن والتوصيل" : "Shipping & delivery",
      items: [
        {
          q: ar ? "بتوصّلوا لأي محافظات؟" : "Which governorates do you deliver to?",
          a: ar ? "بنوصّل لكل محافظات مصر." : "We deliver to all Egyptian governorates.",
        },
        {
          q: ar ? "تكلفة الشحن بتتحسب إزاي؟" : "How is shipping calculated?",
          a: ar
            ? "تكلفة الشحن بتتحدد حسب حجم الطلب والمحافظة."
            : "Shipping cost depends on the size of the order and the governorate.",
        },
        {
          q: ar ? "هعرف تكلفة الشحن إمتى؟" : "When will I know the shipping cost?",
          a: ar
            ? "لما حجم الطلب والمحافظة يتحددوا، بنوضّحلك تكلفة الشحن."
            : "Once the order size and governorate are set, we show you the shipping cost.",
        },
      ],
    },
    {
      title: ar ? "الضمان والمرتجعات" : "Warranty & returns",
      items: [
        {
          q: ar ? "في ضمان على المنتجات؟" : "Do products carry a warranty?",
          a: ar ? (
            <>
              أيوه، مونترا بتقدّم ضمان مكتوب. التفاصيل كاملة في{" "}
              <Link href="/warranty" className={linkClass}>صفحة الضمان</Link>.
            </>
          ) : (
            <>
              Yes, Montra provides a written warranty. Full details are on the{" "}
              <Link href="/warranty" className={linkClass}>warranty page</Link>.
            </>
          ),
        },
        {
          q: ar ? "إزاي أبدأ طلب مرتجع؟" : "How do I start a return?",
          a: ar
            ? "طلب المرتجع بيبدأ من صفحة الطلب نفسه."
            : "Returns are started from the order page.",
        },
        {
          q: ar ? "لو في مشكلة في الطلب أعمل إيه؟" : "What if there is a problem with my order?",
          a: ar
            ? "افتح الطلب وابدأ منه، أو كلّمنا على واتساب أو افتح تذكرة دعم."
            : "Open the order and start from there, or reach us on WhatsApp or open a support ticket.",
        },
      ],
    },
    {
      title: ar ? "الخدمات" : "Services",
      items: [
        {
          q: ar ? "رسوم المعاينة بتتحسب إزاي؟" : "What happens to the inspection fee?",
          a: ar
            ? "رسوم المعاينة بتتخصم من تكلفة التنفيذ."
            : "The inspection fee is deducted from the execution cost.",
        },
        {
          q: ar ? "عقود الصيانة بتتدفع إزاي؟" : "How are maintenance contracts billed?",
          a: ar ? "عقود الصيانة شهرية." : "Maintenance contracts are monthly.",
        },
        {
          q: ar ? "أطلب خدمة منين؟" : "Where do I request a service?",
          a: ar
            ? "كلّمنا على واتساب أو بالتليفون أو افتح تذكرة."
            : "Contact us on WhatsApp or by phone, or open a ticket.",
        },
      ],
    },
  ];

  const cardClass = "flex min-h-14 items-start gap-3 p-4 transition-colors hover:bg-surface";

  return (
    <>
      <PageHero
        variant="photo"
        size="medium"
        image={media("help", locale)}
        imageSizes="(min-width: 768px) 100vw, 360px"
        title={ar ? "مركز المساعدة" : "Help center"}
        description={ar ? "إجابات سريعة، ولو محتاج حد — إحنا موجودين." : "Quick answers, and if you need someone, we are here."}
      />

      <Section>
        <div className="grid gap-4 md:grid-cols-3">
          {phone && (
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="block">
              <Card className={cardClass}>
                <Phone className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <div>
                  <h2 className="text-h3">{ar ? "اتصل بينا" : "Call us"}</h2>
                  <p className="text-small text-muted-foreground" dir="ltr">{phone}</p>
                </div>
              </Card>
            </a>
          )}
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="block">
              <Card className={cardClass}>
                <MessageCircle className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <div>
                  <h2 className="text-h3">{ar ? "واتساب" : "WhatsApp"}</h2>
                  <p className="text-small text-muted-foreground">{ar ? "ابعتلنا رسالة ونرد عليك" : "Send us a message"}</p>
                </div>
              </Card>
            </a>
          )}
          <Link href="/support/new" className="block">
            <Card className={cardClass}>
              <Ticket className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <div>
                <h2 className="text-h3">{ar ? "افتح تذكرة دعم" : "Open a support ticket"}</h2>
                <p className="text-small text-muted-foreground">{ar ? "يتطلب تسجيل الدخول" : "Requires signing in"}</p>
              </div>
            </Card>
          </Link>
        </div>
      </Section>

      <Section tone="surface">
        <div className="mx-auto max-w-3xl space-y-10">
          {groups.map((g) => (
            <div key={g.title}>
              <h2 className="text-h2 mb-4">{g.title}</h2>
              <div className="space-y-3">
                {g.items.map((f) => (
                  <details key={f.q} className="group rounded-md border bg-card">
                    <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 text-body font-medium [&::-webkit-details-marker]:hidden">
                      <span>{f.q}</span>
                      <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <div className="px-4 pb-4 text-body text-muted-foreground">{f.a}</div>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <nav aria-label={ar ? "روابط مفيدة" : "Useful links"} className="flex flex-wrap gap-x-6 gap-y-3">
          <Link href="/warranty" className={linkClass}>{ar ? "الضمان" : "Warranty"}</Link>
          <Link href="/terms" className={linkClass}>{ar ? "الشروط والأحكام" : "Terms"}</Link>
          <Link href="/privacy" className={linkClass}>{ar ? "سياسة الخصوصية" : "Privacy"}</Link>
          <Link href="/support" className={linkClass}>{ar ? "تذاكري" : "My tickets"}</Link>
        </nav>
      </Section>
    </>
  );
}
