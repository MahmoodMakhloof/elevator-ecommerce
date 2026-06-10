"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { getServices } from "@/lib/api";
import { motion } from "framer-motion";
import {
  Wrench,
  Package,
  HeadphonesIcon,
  Shield,
  Truck,
  ClipboardCheck,
  Zap,
  ArrowLeft,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import {
  MarketingSection,
  MarketingHeading,
  SkeletonBlock,
  revealContainer,
  revealItem,
} from "./_marketing-kit";

interface Service {
  id: string;
  title: string;
  titleAr?: string;
  description: string;
  descriptionAr?: string;
  icon?: string;
  image?: string;
}

const defaultIcons = [Wrench, Package, HeadphonesIcon, Shield, Truck, ClipboardCheck];

export function ServicesSection() {
  const { t, locale } = useI18n();
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchServices = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await getServices();
      if (Array.isArray(data) && data.length > 0) {
        setServices(data);
      } else {
        setServices([]);
      }
    } catch (error) {
      console.error("Failed to fetch services:", error);
      setServices([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  if (loading) {
    return (
      <MarketingSection id="services" tone="background">
        <div className="container-custom">
          <div className="mx-auto mb-14 flex max-w-3xl flex-col items-center gap-4 text-center">
            <SkeletonBlock className="h-7 w-32 rounded-full" />
            <SkeletonBlock className="h-10 w-72" />
            <SkeletonBlock className="h-5 w-96 max-w-full" />
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="overflow-hidden rounded-lg border border-border bg-card p-5 shadow-sm"
              >
                <SkeletonBlock className="mb-5 h-44 w-full rounded-md" />
                <SkeletonBlock className="mb-3 h-6 w-3/4" />
                <SkeletonBlock className="h-4 w-full" />
              </div>
            ))}
          </div>
        </div>
      </MarketingSection>
    );
  }

  if (error && !services.length) {
    return (
      <MarketingSection id="services" tone="background">
        <div className="container-custom">
          <ErrorState onRetry={fetchServices} />
        </div>
      </MarketingSection>
    );
  }

  if (!services.length) {
    return null;
  }

  return (
    <MarketingSection id="services" tone="background">
      <div className="container-custom">
        <MarketingHeading
          eyebrow={t.services.badge}
          eyebrowIcon={Zap}
          title={t.services.title}
          highlight={t.services.titleHighlight}
          description={t.services.description}
          className="mb-14"
        />

        <motion.div
          variants={revealContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {services.map((service, index) => {
            const IconComponent = defaultIcons[index % defaultIcons.length];
            const hasImage = Boolean(service.image);
            const title =
              locale === "ar" && service.titleAr ? service.titleAr : service.title;
            const description =
              locale === "ar" && service.descriptionAr
                ? service.descriptionAr
                : service.description;

            return (
              <motion.article
                key={service.id}
                variants={revealItem}
                className="hover-lift group flex h-full cursor-pointer flex-col overflow-hidden rounded-lg border border-border bg-card p-5 shadow-sm"
              >
                <div className="relative mb-5 h-44 w-full overflow-hidden rounded-md bg-accent">
                  {hasImage ? (
                    <Image
                      src={service.image as string}
                      alt={title}
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                      sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-engineered-grid text-primary">
                      <IconComponent className="size-12" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/30 to-transparent" />
                  <span className="absolute bottom-3 start-3 inline-flex size-9 items-center justify-center rounded-md bg-card/90 text-primary shadow-sm backdrop-blur-sm">
                    <IconComponent className="size-4" />
                  </span>
                </div>

                <div className="flex flex-1 flex-col">
                  <h3 className="mb-2 text-lg font-semibold leading-snug tracking-tight text-card-foreground transition-colors group-hover:text-primary">
                    {title}
                  </h3>
                  <p className="flex-grow text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                  <div className="mt-4 flex justify-start border-t border-border pt-4">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-all group-hover:gap-3">
                      {t.services.discoverMore}
                      <ArrowLeft className="size-4 rtl:rotate-180" />
                    </span>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="mt-14 text-center"
        >
          <Button asChild variant="electric" size="lg" className="group">
            <a href="/marketplace">
              {t.services.viewAllServices}
              <ArrowLeft className="size-5 transition-transform group-hover:-translate-x-1 rtl:rotate-180 rtl:group-hover:translate-x-1" />
            </a>
          </Button>
        </motion.div>
      </div>
    </MarketingSection>
  );
}
