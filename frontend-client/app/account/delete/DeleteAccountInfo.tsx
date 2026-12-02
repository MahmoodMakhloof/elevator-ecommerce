"use client";

import Link from "next/link";
import { CalendarDays, Check, Clock, Smartphone, Trash2, Archive, Mail } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { useAuthStore } from "@/lib/store/auth.store";

interface Block {
  icon: typeof Trash2;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
}

export function DeleteAccountInfo() {
  const { locale, dir } = useI18n();
  const { contact } = useSiteConfig();
  const user = useAuthStore((s) => s.user);
  const email = contact.supportEmail || contact.email;
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const blocks: Block[] = [
    {
      icon: Smartphone,
      title: L("طريقة حذف الحساب", "How to delete your account"),
      bullets: [
        L(
          "من تطبيق «مونترا»: الحساب ← حذف الحساب.",
          "In the Montra app: Account → Delete account.",
        ),
        L(
          "من تطبيق «مونترا للأعمال» (التجار ومصانع الكبائن): المزيد ← الإعدادات ← حذف الحساب.",
          "In the Montra Business app (traders and cabin factories): More → Settings → Delete account.",
        ),
        L("من الموقع: الملف الشخصي ← حذف الحساب.", "On the website: Profile → Delete account."),
        L(
          "من بوابة التجار: الإعدادات ← الأمان ← حذف الحساب.",
          "On the trader portal: Settings → Security → Delete account.",
        ),
        L(
          "نطلب منك تأكيد الحذف برمز يصل إلى رقم الدخول على واتساب (أو برسالة SMS)، أو بكلمة المرور إن كان حسابك بالبريد الإلكتروني.",
          "We ask you to confirm with a code sent to your sign-in number on WhatsApp (or by SMS), or with your password for an email account.",
        ),
        L(
          `إن لم تتمكن من الدخول إلى حسابك، راسلنا${email ? ` على ${email}` : ""} من البريد أو الرقم المسجّل، وسنحذفه خلال 30 يوماً بعد التحقق من ملكيتك له.`,
          `If you cannot sign in, write to us${email ? ` at ${email}` : ""} from the registered email or number, and we will delete it within 30 days after verifying that it is yours.`,
        ),
      ],
    },
    {
      icon: Trash2,
      title: L("ما الذي يُحذف فوراً", "What is deleted immediately"),
      bullets: [
        L("الاسم ورقم الهاتف والبريد الإلكتروني وكلمة المرور.", "Your name, phone number, email address and password."),
        L("العناوين والمفضلة والإشعارات ومحادثات المساعد.", "Addresses, favourites, notifications and assistant chats."),
        L("رموز الإشعارات الخاصة بأجهزتك، وتُنهى جميع جلسات الدخول.", "Your devices' push tokens; every session is signed out."),
        L(
          "صور طلبات القطع ورسائلها الصوتية ووصفها، وتُلغى الطلبات المفتوحة.",
          "Photos, voice notes and descriptions of your part requests; open requests are cancelled.",
        ),
        L("وثائق التوثيق (الهوية، السجل التجاري) وملفاتها.", "Verification documents (ID, commercial register) and their files."),
        L("ربط واتساب لمتابعة الطلبات.", "The WhatsApp link for order updates."),
        L(
          "للتجار والمصانع: يُوقف الحساب التجاري، وتُسحب العروض المفتوحة، ولا تصل أي طلبات جديدة.",
          "For traders and factories: the business profile is deactivated, open offers are withdrawn and no new requests arrive.",
        ),
      ],
    },
    {
      icon: Archive,
      title: L("ما الذي نحتفظ به ولماذا", "What we keep, and why"),
      paragraphs: [
        L(
          "نحتفظ بسجلات الطلبات والفواتير وحركات المحفظة والعمولات والتقييمات التي كتبتها، بعد إزالة اسمك ورقمك منها، لأن القانون يلزمنا بحفظ السجلات المالية والضريبية (عادةً حتى 5 سنوات)، ولأن الطرف الآخر في الصفقة يحتاجها. تظهر هذه السجلات باسم «حساب محذوف».",
          "We keep order, invoice, wallet, commission and rating records, with your name and number removed, because the law requires us to keep financial and tax records (usually up to 5 years) and because the other party to the deal needs them. They show as \"Deleted account\".",
        ),
        L(
          "قد تبقى نسخ في النسخ الاحتياطية المشفّرة حتى 30 يوماً ثم تُستبدل تلقائياً.",
          "Copies may remain in encrypted backups for up to 30 days, after which they are overwritten.",
        ),
      ],
    },
    {
      icon: Clock,
      title: L("متى لا يمكن الحذف فوراً", "When deletion has to wait"),
      paragraphs: [
        L(
          "إذا كان لديك طلب شراء لم يُسلَّم، أو طلب إرجاع مفتوح، أو رصيد في المحفظة، أو عربون محفوظ لدى المنصة، أو (للتجار) طلبات مُسندة لم تكتمل أو عمولة مستحقة، فسنوضح لك السبب ونطلب إنهاءه أولاً، حتى لا تفقد أموالك أو يتضرر طرف آخر.",
          "If you have an undelivered order, an open return, a wallet balance, a deposit held by the platform, or (for traders) unfinished assigned orders or commission due, we show you why and ask you to settle it first, so you do not lose money and nobody else is harmed.",
        ),
      ],
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden pb-20" dir={dir}>
      <section className="relative overflow-hidden bg-ink pb-16 pt-16 text-ink-foreground md:pb-20 md:pt-20">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-3 md:px-6">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <Badge variant="electric" className="bg-electric/15">
              <Trash2 className="size-3.5" />
              {L("حسابك", "Your account")}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{L("حذف حساب مونترا", "Delete your Montra account")}</h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "يمكنك حذف حسابك في أي وقت، مجاناً، من التطبيق أو الموقع. هذه الصفحة تشرح الطريقة وما يحدث لبياناتك.",
                "You can delete your account at any time, free of charge, from the app or the website. This page explains how, and what happens to your data.",
              )}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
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
          <Card className="border-primary/20 bg-accent">
            <CardContent className="flex flex-col items-center gap-3 p-4 text-center sm:p-5">
              <p className="text-sm text-muted-foreground">
                {user
                  ? L("أنت مسجّل الدخول. يمكنك حذف حسابك الآن من صفحة الملف الشخصي.", "You are signed in. You can delete your account now from your profile.")
                  : L("سجّل الدخول لحذف حسابك من الموقع.", "Sign in to delete your account on the website.")}
              </p>
              <Button asChild variant="destructive">
                <Link href={user ? "/profile" : "/login?redirect=/profile"}>
                  <Trash2 className="size-4" />
                  {L("حذف حسابي", "Delete my account")}
                </Link>
              </Button>
            </CardContent>
          </Card>

          {blocks.map((b) => (
            <Card key={b.title}>
              <CardContent className="p-4 sm:p-5">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent">
                    <b.icon className="size-5 text-primary" />
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight md:text-xl">{b.title}</h2>
                </div>
                {b.paragraphs?.map((p, i) => (
                  <p key={i} className="mb-3 text-sm leading-relaxed text-muted-foreground">
                    {p}
                  </p>
                ))}
                {b.bullets && (
                  <ul className="space-y-2.5">
                    {b.bullets.map((item, i) => (
                      <li key={i} className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-3 text-sm leading-relaxed text-muted-foreground">
                        <Check className="mt-0.5 size-4 shrink-0 text-success" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}

          <p className="flex flex-wrap items-center justify-center gap-2 pt-2 text-center text-sm text-muted-foreground">
            <Mail className="size-4" />
            <Link href="/privacy" className="font-semibold text-primary hover:underline">
              {L("سياسة الخصوصية", "Privacy policy")}
            </Link>
            ·
            <Link href="/terms" className="font-semibold text-primary hover:underline">
              {L("شروط الاستخدام", "Terms of use")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
