"use client";

import { motion, type Variants } from "framer-motion";
import { useEffect, useState } from "react";
import { getCompanySettingsByKeys } from "@/lib/api";
import {
  ArrowLeft,
  ArrowRight,
  Mail,
  Phone,
  Rocket,
  MessageCircle,
  Settings,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";

interface CTASectionProps {
  variant?: "featured" | "final";
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.04 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
  },
};

export function CTASection({ variant = "final" }: CTASectionProps) {
  const { t } = useI18n();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const isFeatured = variant === "featured";

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getCompanySettingsByKeys([
          "company.phone",
          "company.email",
          "social.whatsapp",
        ]);
        const map: Record<string, string> = {};
        res.forEach((s) => (map[s.key] = s.value ?? ""));
        setSettings(map);
      } catch {}
    };
    load();
  }, []);

  const content = isFeatured ? t.cta.featured : t.cta.final;

  return (
    <section
      id={isFeatured ? "shop-cta" : "contact"}
      className="relative overflow-hidden bg-ink py-16 text-ink-foreground md:py-24"
    >
      {/* Engineered blueprint motif + restrained electric glow */}
      <div aria-hidden className="absolute inset-0">
        <div className="blueprint-grid absolute inset-0 opacity-50" />
        <div
          className={`absolute inset-0 ${
            isFeatured
              ? "bg-[radial-gradient(circle_at_50%_-20%,hsl(var(--electric)/0.18),transparent_55%)]"
              : "bg-[radial-gradient(circle_at_50%_-20%,hsl(var(--primary)/0.22),transparent_55%)]"
          }`}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_120%,hsl(var(--electric)/0.14),transparent_50%)]" />
      </div>

      <div className="container-custom relative z-10">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="mx-auto max-w-4xl text-center"
        >
          <motion.div variants={itemVariants} className="mb-5 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-electric/30 bg-electric/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-electric">
              {isFeatured ? (
                <Settings className="size-3.5" />
              ) : (
                <Rocket className="size-3.5" />
              )}
              {content.badge}
            </span>
          </motion.div>

          <motion.h2
            variants={itemVariants}
            className="mb-6 text-balance text-3xl font-bold leading-[1.12] tracking-tight text-ink-foreground md:text-4xl lg:text-5xl"
          >
            {content.title}
          </motion.h2>

          <motion.p
            variants={itemVariants}
            className="mx-auto mb-10 max-w-2xl text-base leading-relaxed text-ink-foreground/75 md:text-lg"
          >
            {content.description}
          </motion.p>

          <motion.div
            variants={itemVariants}
            className="mb-14 flex flex-col justify-center gap-4 sm:flex-row"
          >
            <Button
              asChild
              variant="electric"
              size="xl"
              className="group w-full sm:w-auto"
            >
              <a
                href={
                  isFeatured
                    ? "/marketplace"
                    : `tel:${settings["company.phone"] || ""}`
                }
              >
                {content.primaryBtn}
                <ArrowLeft className="size-5 transition-transform group-hover:-translate-x-1 rtl:rotate-180 rtl:group-hover:translate-x-1" />
              </a>
            </Button>

            <Button
              asChild
              size="xl"
              className="w-full border border-ink-foreground/20 bg-ink-foreground/5 text-ink-foreground backdrop-blur-sm hover:bg-ink-foreground/10 hover:border-ink-foreground/30 sm:w-auto"
            >
              <a
                href={
                  isFeatured
                    ? "/services"
                    : `https://wa.me/${settings["social.whatsapp"]?.replace(
                        /\D/g,
                        ""
                      )}`
                }
                target={!isFeatured ? "_blank" : "_self"}
              >
                {isFeatured ? (
                  <ArrowRight className="size-5 rtl:rotate-180" />
                ) : (
                  <MessageCircle className="size-5 text-success" />
                )}
                {content.secondaryBtn}
              </a>
            </Button>
          </motion.div>

          {/* Contact Cards (final variant only) */}
          {!isFeatured && (
            <motion.div
              variants={containerVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.5 }}
              className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <ContactCard
                href={`mailto:${
                  settings["company.email"] || "info@montralift.com"
                }`}
                icon={<Mail className="size-5" />}
                label={t.cta.contact.email}
                value={settings["company.email"] || "info@montralift.com"}
              />
              <ContactCard
                href={`tel:${settings["company.phone"] || "+201016180477"}`}
                icon={<Phone className="size-5" />}
                label={t.cta.contact.phone}
                value={settings["company.phone"] || "01016180477"}
              />
              {settings["social.whatsapp"] && (
                <ContactCard
                  href={`https://wa.me/${settings["social.whatsapp"].replace(
                    /\D/g,
                    ""
                  )}`}
                  icon={<MessageCircle className="size-5" />}
                  label={t.cta.contact.whatsapp}
                  value="WhatsApp"
                />
              )}
            </motion.div>
          )}
        </motion.div>
      </div>
    </section>
  );
}

function ContactCard({
  href,
  icon,
  label,
  value,
}: {
  href: string;
  icon: React.ReactNode;
  label: React.ReactNode;
  value: React.ReactNode;
}) {
  return (
    <motion.a
      href={href}
      variants={itemVariants}
      className="group flex items-center gap-4 rounded-lg border border-ink-foreground/10 bg-ink-foreground/[0.04] p-5 text-start backdrop-blur-sm transition-all duration-300 hover:border-electric/40 hover:bg-ink-foreground/[0.07]"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-md border border-electric/25 bg-electric/10 text-electric">
        {icon}
      </span>
      <div className="overflow-hidden">
        <p className="text-sm text-ink-foreground/60">{label}</p>
        <p className="truncate text-base font-semibold text-ink-foreground transition-colors group-hover:text-electric">
          {value}
        </p>
      </div>
    </motion.a>
  );
}
