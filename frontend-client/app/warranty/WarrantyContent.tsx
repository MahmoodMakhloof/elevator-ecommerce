"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { TrustRow } from "@/components/ui/trust-row";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { EditorialBody, EditorialSection } from "@/components/editorial/EditorialBody";
import { useI18n } from "@/lib/i18n";
import {
  ShieldCheck,
  RotateCcw,
  Handshake,
  BadgeCheck,
  X,
  AlertTriangle,
  PackageX,
  FileText,
  MessageSquare,
  ArrowRight,
  ShoppingCart,
} from "lucide-react";

export function WarrantyContent() {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const covered = [
    {
      icon: BadgeCheck,
      title: L("ضمان الأصالة", "Authenticity guarantee"),
      description: L(
        "كل القطع المعروضة على المنصّة بتيجي من موردين معتمدين تم فحصهم والتحقق منهم. لو وصلتك قطعة غير أصلية أو مختلفة عن الوصف، بنرجّع لك فلوسك بالكامل.",
        "Every part listed on the platform comes from certified suppliers who have been vetted and verified. If you receive a non-genuine part or one different from its description, you get a full refund."
      ),
    },
    {
      icon: RotateCcw,
      title: L("إرجاع خلال ١٤ يوم", "Returns within 14 days"),
      description: L(
        "تقدر تطلب إرجاع أي قطعة خلال ١٤ يوم من تاريخ الاستلام لو كانت معيوبة، تالفة، أو غير مطابقة للمواصفات المعلنة.",
        "You can request a return of any part within 14 days of delivery if it is defective, damaged, or not matching the listed specifications."
      ),
    },
    {
      icon: PackageX,
      title: L("الاستبدال", "Exchanges"),
      description: L(
        "لو القطعة سليمة بس مش مناسبة لاحتياجك (مقاس أو موديل مختلف)، تقدر تطلب استبدالها خلال نفس المدة بشرط تكون بحالتها الأصلية وبغلافها.",
        "If the part is intact but not the right fit (wrong size or model), you can request an exchange within the same window, provided it is in its original condition and packaging."
      ),
    },
    {
      icon: Handshake,
      title: L("وساطة المنصّة في النزاعات", "Platform-mediated disputes"),
      description: L(
        "في أي خلاف مع المورد — تأخير، قطعة ناقصة، جودة مختلفة — مونترا هي اللي بتتدخل وتحلّ الموضوع نيابة عنك. مش محتاج تتعامل مع المورّد مباشرة أبداً.",
        "In any disagreement with a supplier — delays, missing parts, quality issues — Montra steps in and resolves it on your behalf. You never have to deal with the supplier directly."
      ),
    },
  ];

  const notCovered = [
    L(
      "أي صفقة بتتم خارج المنصّة — لو اشتريت من المورد مباشرة (تليفون، واتساب، زيارة) بتفقد كل الحماية والضمانات نهائياً.",
      "Any deal made off-platform — if you buy directly from the supplier (phone, WhatsApp, in person) you lose all protection and guarantees entirely."
    ),
    L(
      "التلف الناتج عن سوء التركيب أو الاستخدام الخاطئ بعد الاستلام.",
      "Damage caused by improper installation or misuse after delivery."
    ),
    L(
      "القطع اللي اتفتحت أو اتركّبت أو اتعدّل عليها (ما عدا حالات العيوب المصنعية).",
      "Parts that have been opened, installed, or modified (except in cases of manufacturing defects)."
    ),
    L(
      "طلبات الإرجاع بعد مرور ١٤ يوم من تاريخ الاستلام.",
      "Return requests submitted more than 14 days after delivery."
    ),
  ];

  const steps = [
    {
      icon: FileText,
      title: L("افتح طلبك", "Open your order"),
      description: L(
        "روح لصفحة «طلباتي» واختار الطلب اللي فيه المشكلة.",
        "Go to “My orders” and select the order with the issue."
      ),
    },
    {
      icon: RotateCcw,
      title: L("اطلب إرجاع أو استبدال", "Request a return or exchange"),
      description: L(
        "اضغط «طلب إرجاع»، اختار القطعة والسبب، وارفع صور لو متاح — كل ده خلال ١٤ يوم من الاستلام.",
        "Click “Request return”, choose the part and reason, and upload photos if available — all within 14 days of delivery."
      ),
    },
    {
      icon: Handshake,
      title: L("مونترا تتولى الباقي", "Montra handles the rest"),
      description: L(
        "فريقنا بيراجع الطلب، يتواصل مع المورد نيابة عنك، ويرجّع لك فلوسك أو يستبدل القطعة.",
        "Our team reviews the request, deals with the supplier on your behalf, and refunds you or replaces the part."
      ),
    },
  ];

  const toc = [
    { id: "warranty-coverage", label: L("إيه اللي بيغطيه الضمان؟", "What does the guarantee cover?") },
    { id: "warranty-not-covered", label: L("إيه اللي مش مشمول؟", "What is NOT covered?") },
    { id: "warranty-claim", label: L("إزاي تفتح طلب إرجاع أو نزاع؟", "How to open a return or dispute") },
  ];

  return (
    <>
      <PageHero
        variant="compact"
        eyebrow={t.guarantee.badge}
        title={t.guarantee.title}
        description={L(
          "كل طلب بيتم من خلال مونترا محمي بالكامل: إرجاع واستبدال خلال ١٤ يوم، ضمان الأصالة، ووساطة كاملة في أي نزاع — من غير ما تتعامل مع المورّد مباشرة.",
          "Every order placed through Montra is fully protected: 14-day returns and exchanges, authenticity guarantee, and full mediation in any dispute — without ever dealing with the supplier directly."
        )}
        actions={
          <TrustRow
            items={[
              { icon: RotateCcw, label: t.guarantee.compactReturns },
              { icon: BadgeCheck, label: t.guarantee.compactAuthenticity },
              { icon: Handshake, label: t.guarantee.compactMediation },
            ]}
          />
        }
      />

      <Section>
        <EditorialBody toc={toc} tocLabel={L("المحتويات", "Contents")}>
          <div className="space-y-12">
            {/* WHAT'S COVERED */}
            <EditorialSection id={toc[0].id} icon={ShieldCheck} title={toc[0].label}>
              <p className="text-body leading-relaxed text-muted-foreground">
                {L(
                  "أربع طبقات حماية لكل طلب بيتم من خلال المنصّة.",
                  "Four layers of protection for every order placed through the platform."
                )}
              </p>
              <ul className="mt-6 space-y-6">
                {covered.map((item) => (
                  <li key={item.title} className="flex items-start gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded bg-success-soft text-success">
                      <item.icon className="size-5" aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-body font-semibold text-foreground">{item.title}</h3>
                      <p className="mt-1 text-body leading-relaxed text-muted-foreground">{item.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </EditorialSection>

            {/* WHAT'S NOT COVERED */}
            <EditorialSection id={toc[1].id} icon={AlertTriangle} title={toc[1].label}>
              <p className="text-body leading-relaxed text-muted-foreground">{t.guarantee.onPlatformOnly}</p>
              <Card className="mt-6 border-destructive/30 p-5 md:p-6">
                <ul className="space-y-4">
                  {notCovered.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <X className="mt-1 size-4 shrink-0 text-destructive" aria-hidden />
                      <span
                        className={`text-body leading-relaxed ${
                          idx === 0 ? "font-semibold text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
              <Alert variant="warning" role="note" className="mt-4">
                <AlertTriangle className="size-4" aria-hidden />
                <AlertDescription className="text-body">
                  {L(
                    "خليك دايماً جوّه المنصّة: الشراء خارج مونترا يعني لا إرجاع، لا ضمان أصالة، ولا حد يقف جنبك لو حصل نزاع.",
                    "Always stay on-platform: buying outside Montra means no returns, no authenticity guarantee, and no one on your side if a dispute happens."
                  )}
                </AlertDescription>
              </Alert>
            </EditorialSection>

            {/* HOW TO OPEN A RETURN / DISPUTE */}
            <EditorialSection id={toc[2].id} icon={FileText} title={toc[2].label}>
              <p className="text-body leading-relaxed text-muted-foreground">
                {L(
                  "ثلاث خطوات بسيطة — ومونترا بتتولى التواصل مع المورد بالكامل.",
                  "Three simple steps — Montra handles all communication with the supplier."
                )}
              </p>
              <ol className="mt-6 space-y-6">
                {steps.map((step, idx) => (
                  <li key={step.title} className="flex items-start gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-small font-semibold text-primary">
                      {idx + 1}
                    </span>
                    <div>
                      <h3 className="text-body font-semibold text-foreground">{step.title}</h3>
                      <p className="mt-1 text-body leading-relaxed text-muted-foreground">{step.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button size="touch" variant="electric" asChild>
                  <Link href="/orders">
                    {L("روح لطلباتي", "Go to my orders")}
                    <ArrowRight className="size-5 rtl:rotate-180" />
                  </Link>
                </Button>
                <Button size="touch" variant="outline" asChild>
                  <Link href="/support">
                    <MessageSquare className="size-5" />
                    {L("تواصل مع الدعم", "Contact support")}
                  </Link>
                </Button>
              </div>
            </EditorialSection>
          </div>
        </EditorialBody>
      </Section>

      {/* FINAL CTA */}
      <Section tone="surface">
        <div className="mx-auto max-w-2xl text-center">
          <ShieldCheck className="mx-auto size-8 text-primary" aria-hidden />
          <h2 className="mt-4 text-h2 text-foreground">{L("اشتري وأنت مطمّن", "Buy with confidence")}</h2>
          <p className="mt-3 text-body text-muted-foreground">
            {L(
              "كل طلب من خلال مونترا محمي بضمان كامل. ابدأ التسوق دلوقتي.",
              "Every order through Montra is fully protected. Start shopping now."
            )}
          </p>
          <Button size="touch" variant="default" asChild className="mt-6">
            <Link href="/items">
              <ShoppingCart className="size-5" />
              {L("تصفح المنتجات", "Browse products")}
            </Link>
          </Button>
        </div>
      </Section>
    </>
  );
}
