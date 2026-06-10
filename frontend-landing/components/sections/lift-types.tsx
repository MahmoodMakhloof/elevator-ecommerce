"use client";

import { useEffect, useState } from "react";
import { getLiftTypes } from "@/lib/api";
import { motion } from "framer-motion";
import { Boxes, ArrowLeft, ImageOff } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  MarketingSection,
  MarketingHeading,
  SkeletonBlock,
  revealContainer,
  revealItem,
} from "./_marketing-kit";

interface LiftType {
  id: string;
  title: string;
  description: string;
  image?: string;
}

export function LiftTypesSection() {
  const { t } = useI18n();
  const [liftTypes, setLiftTypes] = useState<LiftType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLiftTypes = async () => {
      try {
        const data = await getLiftTypes();
        setLiftTypes(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch lift types:", error);
        // بيانات وهمية للـ Demo/Fallback
        setLiftTypes([
          {
            id: "1",
            title: "المصاعد السكنية",
            description:
              "حلول متكاملة للمباني السكنية والشقق، مع التركيز على الأمان والهدوء.",
            image: "/images/dummy-residental.jpg",
          },
          {
            id: "2",
            title: "مصاعد المستشفيات",
            description:
              "مصاعد طبية متخصصة (نقالات) مع قدرة تحمل عالية وأنظمة تحكم دقيقة وسريعة.",
            image: "/images/dummy-hospital.jpg",
          },
          {
            id: "3",
            title: "مصاعد البضائع والمصانع",
            description:
              "أنظمة رفع قوية مخصصة لنقل الأحمال الثقيلة في المستودعات والمراكز اللوجستية.",
            image: "/images/dummy-cargo.jpg",
          },
          {
            id: "4",
            title: "المصاعد البانورامية",
            description:
              "تصميمات زجاجية فاخرة تعزز الجمالية وتوفر رؤية خارجية للمراكز التجارية والفنادق.",
            image: "/images/dummy-panoramic.jpg",
          },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchLiftTypes();
  }, []);

  if (loading) {
    return (
      <MarketingSection id="lift-types" tone="background">
        <div className="container-custom">
          <div className="mx-auto mb-14 flex max-w-3xl flex-col items-center gap-4 text-center">
            <SkeletonBlock className="h-7 w-36 rounded-full" />
            <SkeletonBlock className="h-10 w-80" />
            <SkeletonBlock className="h-5 w-96 max-w-full" />
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
              >
                <SkeletonBlock className="h-64 w-full rounded-none" />
                <div className="p-6">
                  <SkeletonBlock className="mb-3 h-6 w-3/4" />
                  <SkeletonBlock className="h-4 w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </MarketingSection>
    );
  }

  if (!liftTypes.length) {
    return null;
  }

  return (
    <MarketingSection id="lift-types" tone="background">
      <div className="container-custom">
        <MarketingHeading
          eyebrow={t.liftTypes.badge}
          eyebrowIcon={Boxes}
          title={t.liftTypes.title}
          highlight={t.liftTypes.titleHighlight}
          description={t.liftTypes.description}
          className="mb-14"
        />

        <motion.div
          variants={revealContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {liftTypes.map((liftType) => (
            <motion.article
              key={liftType.id}
              variants={revealItem}
              className="hover-lift group flex h-full cursor-pointer flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm"
            >
              <div className="relative h-64 w-full overflow-hidden bg-surface">
                {liftType.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={liftType.image}
                    alt={liftType.title}
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex size-full flex-col items-center justify-center gap-2 bg-engineered-grid text-muted-foreground">
                    <ImageOff className="size-8" />
                    <span className="text-xs font-medium uppercase tracking-wider">
                      {t.items.noImage}
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-ink/65 via-ink/10 to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-100" />
                <h3 className="absolute bottom-4 start-4 end-4 text-xl font-semibold leading-snug tracking-tight text-ink-foreground">
                  {liftType.title}
                </h3>
              </div>

              <div className="flex flex-1 flex-col p-6">
                <p className="line-clamp-3 flex-grow text-sm leading-relaxed text-muted-foreground">
                  {liftType.description}
                </p>
                <div className="mt-4 flex justify-start border-t border-border pt-4">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-all group-hover:gap-3">
                    {t.liftTypes.viewDetails}
                    <ArrowLeft className="size-4 rtl:rotate-180" />
                  </span>
                </div>
              </div>
            </motion.article>
          ))}
        </motion.div>
      </div>
    </MarketingSection>
  );
}
