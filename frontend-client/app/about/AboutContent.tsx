"use client";

import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { TrustRow } from "@/components/ui/trust-row";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/media";
import { INTENT_TILES, PRIMARY_CTA, pick } from "@/lib/navigation/site-nav";
import {
  ArrowRight, Boxes, Building2, CheckCircle2, Cog, Factory, FileText, MapPin,
  Package, ShieldCheck, Truck, Users, Wrench, type LucideIcon,
} from "lucide-react";

/** What Montra does, in nav order. Labels and links come from INTENT_TILES. */
const SERVICES: { href: string; icon: LucideIcon; ar: string; en: string }[] = [
  {
    href: "/services/installation",
    icon: Building2,
    ar: "من المعاينة الهندسية والتصميم للتوريد والتركيب والتشغيل، بضمان مكتوب.",
    en: "From the engineering survey and design to supply, installation and handover, under a written warranty.",
  },
  {
    href: "/services/maintenance",
    icon: Wrench,
    ar: "إصلاح الأعطال وعقود صيانة شهرية تحافظ على مصعدك شغّال وآمن.",
    en: "Breakdown repair and monthly maintenance contracts that keep your elevator running safely.",
  },
  {
    href: "/studio",
    icon: Boxes,
    ar: "صمّم كابينتك بنفسك: المقاس والخامات والشكل، وشوف السعر أونلاين قبل التنفيذ.",
    en: "Design your own cabin — size, finishes and look — and see the price online before it is built.",
  },
  {
    href: "/categories",
    icon: Package,
    ar: "قطع غيار أصلية لكل الماركات بأسعار واضحة وتوصيل لكل المحافظات.",
    en: "Genuine spare parts for every brand at clear prices, delivered to every governorate.",
  },
];

export function AboutContent() {
  const { t, locale } = useI18n();
  const team = media("about-team", locale);
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const services = SERVICES.map((s) => ({
    ...s,
    label: pick(INTENT_TILES.find((tile) => tile.href === s.href)?.label ?? { ar: "", en: "" }, locale),
  }));

  const audiences = [
    {
      icon: Building2,
      title: L("لأصحاب العقارات والسكان", "For building owners & residents"),
      points: [
        L("جهة واحدة مسؤولة عن مصعدك من أول المعاينة لحد الصيانة", "One company accountable for your elevator, from the first survey to maintenance"),
        L("سعر واضح قبل التنفيذ، من غير مفاجآت", "A clear price before any work starts — no surprises"),
        L("ضمان مكتوب على التركيب وقطع الغيار", "A written warranty on installation and spare parts"),
      ],
    },
    {
      icon: Users,
      title: L("للشركات والمقاولين", "For companies & contractors"),
      points: [
        L("ارفع قائمة المواد لمشروعك واستلم عرض سعر واحد", "Upload your project's bill of materials and get one quote"),
        L("من القطعة الواحدة لحد المصعد الكامل — في طلب واحد", "From a single part to a complete elevator — in one order"),
        L("قطع أصلية موثّقة ودفع آمن على حساب مونترا", "Verified genuine parts and secure payment to Montra"),
      ],
    },
    {
      icon: Factory,
      title: t.about.suppliers.title,
      points: [t.about.suppliers.point1, t.about.suppliers.point2, t.about.suppliers.point3],
    },
  ];

  const values = [
    { icon: ShieldCheck, title: t.about.values.trust.title, description: t.about.values.trust.description },
    {
      icon: Cog,
      title: t.about.values.quality.title,
      description: L(
        "شغل هندسي منظّم في التركيب والصيانة، وقطع أمان بإثبات مصدر — اللي بنركّبه بيحمي الناس اللي بتركب المصعد.",
        "Disciplined engineering in installation and maintenance, and safety parts with proof of origin — what we install protects the people who ride it."
      ),
    },
    {
      icon: MapPin,
      title: t.about.values.region.title,
      description: L(
        "متخصّصين في المصاعد — تركيب وصيانة وكبائن وقطع غيار — وفاهمين سوق مصر والخليج ومتطلباته.",
        "Elevator specialists — installation, maintenance, cabins and spare parts — who understand the Egypt & Gulf market."
      ),
    },
  ];

  return (
    <>
      <PageHero
        variant="photo"
        size="medium"
        image={media("about-hq", locale)}
        imageSizes="(min-width: 768px) 100vw, 360px"
        eyebrow={t.about.badge}
        title={L("شركة مصاعد متكاملة", "A complete elevator company")}
        description={L(
          "مونترا بتركّب المصاعد الجديدة، وبتصونها، وبتصمّم كبائنها، وبتوفّر قطع غيارها الأصلية — كل ده من جهة واحدة مسؤولة قدامك، بسعر واضح وضمان مكتوب.",
          "Montra installs new elevators, maintains them, designs their cabins and supplies their genuine spare parts — all from one accountable company, at a clear price with a written warranty."
        )}
      >
        <TrustRow
          tone="onNavy"
          items={[
            { icon: ShieldCheck, label: L("ضمان مكتوب", "Written warranty") },
            { icon: Truck, label: L("توصيل لكل المحافظات", "Delivery to every governorate") },
            { icon: CheckCircle2, label: L("قطع أصلية", "Genuine parts") },
          ]}
        />
      </PageHero>

      {/* STORY */}
      <Section>
        <div className="grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
          <div className="max-w-[68ch]">
            <SectionHeader eyebrow={t.about.story.eyebrow} title={t.about.story.title} />
            <div className="mt-6 space-y-4 text-body leading-relaxed text-foreground">
              <p>
                {L(
                  "صاحب العمارة اللي محتاج مصعد جديد، أو اللي مصعده عطلان، أو اللي بيدوّر على قطعة غيار، غالبًا بيلفّ على أكتر من جهة: واحد للتركيب، وواحد للصيانة، وواحد للقطع — وكل واحد بسعر مختلف، ومحدش مسؤول عن الصورة كاملة.",
                  "A building owner who needs a new elevator, has one that broke down, or is hunting for a spare part usually ends up going between several parties: one to install, another to maintain, another for parts — each with a different price, and no one accountable for the whole picture."
                )}
              </p>
              <p>
                {L(
                  "مونترا اتعملت تحلّ ده بالظبط: جهة واحدة بتركّب المصعد من المعاينة للتسليم، وبتصونه بعقود شهرية أو تصلّح العطل لما يحصل، وبتخليك تصمّم كابينتك في استوديو الكبائن وتشوف سعرها أونلاين، وبتوفّر قطع الغيار الأصلية لكل الماركات — بسعر واضح وضمان مكتوب وشفافية كاملة.",
                  "Montra was built to fix exactly that: one company that installs your elevator from survey to handover, maintains it on a monthly contract or repairs it when it breaks, lets you design your cabin in Cabin Studio and see its price online, and supplies genuine spare parts for every brand — at a clear price, with a written warranty and full transparency."
                )}
              </p>
            </div>
          </div>
          <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-navy">
            <Image src={team.src} alt={team.alt} fill sizes="(min-width: 1024px) 50vw, 92vw" className="object-cover" />
          </div>
        </div>
      </Section>

      {/* WHAT WE DO */}
      <Section tone="surface">
        <SectionHeader
          eyebrow={L("خدماتنا", "What we do")}
          title={L("كل اللي مصعدك محتاجه", "Everything your elevator needs")}
        />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((s) => {
            const Icon = s.icon;
            return (
              <li key={s.href}>
                <Link
                  href={s.href}
                  className="group block h-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {/* Phones: icon beside the text so the tiles stay scannable; sm+: stacked tile. */}
                  <Card className="flex h-full gap-4 p-5 transition-shadow group-hover:shadow-md sm:flex-col sm:gap-0 md:p-6">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded bg-accent text-primary">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="flex flex-1 flex-col">
                      <h3 className="text-h3 text-foreground sm:mt-4">{s.label}</h3>
                      <p className="mt-1.5 flex-1 text-small text-muted-foreground sm:mt-2">{L(s.ar, s.en)}</p>
                      <span className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-primary sm:mt-3">
                        {L("اعرف أكتر", "Learn more")}
                        <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                      </span>
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      {/* MISSION */}
      <Section>
        <div className="max-w-[68ch]">
          <SectionHeader
            eyebrow={t.about.mission.eyebrow}
            title={L("مصعد آمن وشغّال، من غير وجع دماغ", "A safe, running elevator — without the hassle")}
            description={L(
              "إن كل صاحب عقار وكل شركة يلاقوا عندنا اللي مصعدهم محتاجه — تركيب أو صيانة أو كابينة أو قطعة غيار — بسعر عادل وفي وقته، ويتعاملوا بثقة وشفافية كاملة.",
              "That every building owner and every company finds what their elevator needs with us — installation, maintenance, a cabin or a spare part — at a fair price and on time, with full trust and transparency."
            )}
          />
        </div>
      </Section>

      {/* AUDIENCES */}
      <Section tone="surface">
        <SectionHeader
          eyebrow={L("لمين مونترا؟", "Who we serve")}
          title={L("بنخدم كل اللي ليه علاقة بالمصعد", "Serving everyone with a stake in the elevator")}
        />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {audiences.map((side) => {
            const Icon = side.icon;
            return (
              <Card key={side.title} className="h-full p-5 md:p-6">
                <span className="flex size-11 items-center justify-center rounded bg-accent text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-h3 text-foreground">{side.title}</h3>
                <ul className="mt-4 space-y-3">
                  {side.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-small text-muted-foreground">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      </Section>

      {/* VALUES */}
      <Section>
        <SectionHeader eyebrow={t.about.values.eyebrow} title={t.about.values.title} />
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {values.map((v) => {
            const Icon = v.icon;
            return (
              <div key={v.title} className="border-t border-border pt-6">
                <Icon className="size-6 text-primary" aria-hidden />
                <h3 className="mt-4 text-h3 text-foreground">{v.title}</h3>
                <p className="mt-2 text-body leading-relaxed text-muted-foreground">{v.description}</p>
              </div>
            );
          })}
        </div>
      </Section>

      {/* CTA */}
      <Section tone="navy">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-h2 text-navy-foreground">{t.about.cta.title}</h2>
          <p className="mt-3 text-body text-navy-foreground/75">
            {L(
              "احجز معاينة لمصعدك، أو تصفّح قطع الغيار، أو كلّمنا ونساعدك تختار.",
              "Book an inspection for your elevator, browse spare parts, or talk to us and we will help you choose."
            )}
          </p>
          <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button asChild size="touch" variant="electric">
              <Link href={PRIMARY_CTA.href}>{pick(PRIMARY_CTA.label, locale)}</Link>
            </Button>
            <Button
              asChild
              size="touch"
              variant="outline"
              className="border-navy-foreground/25 bg-navy-foreground/5 text-navy-foreground hover:bg-navy-foreground/10"
            >
              <Link href="/items"><Package className="size-5" aria-hidden />{t.about.cta.browse}</Link>
            </Button>
            <Button asChild size="touch" variant="ghost" className="text-navy-foreground hover:bg-navy-foreground/10">
              <Link href="/support"><FileText className="size-5" aria-hidden />{t.about.cta.contact}</Link>
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}
