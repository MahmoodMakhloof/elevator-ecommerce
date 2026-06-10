"use client";

import { useEffect, useState } from "react";
import { getPortfolio } from "@/lib/api";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ExternalLink, Briefcase, ArrowLeft, CalendarDays } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  MarketingSection,
  MarketingHeading,
  SkeletonBlock,
  revealContainer,
  revealItem,
} from "./_marketing-kit";

interface Project {
  id: string;
  title: string;
  description: string;
  image?: string;
  completed_at?: string;
}

export function PortfolioSection() {
  const { t, locale } = useI18n();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const data = await getPortfolio();
        if (Array.isArray(data) && data.length > 0) {
          setProjects(data.slice(0, 6));
        } else {
          // بيانات وهمية للـ Demo/Fallback
          setProjects([
            {
              id: "p1",
              title: "برج الرواد السكني",
              description:
                "تركيب وصيانة 4 مصاعد فائقة السرعة مع أنظمة تحكم ذكية. تم الانتهاء بنجاح وفق أعلى معايير الأمان.",
              image: "/images/dummy-tower.jpg",
              completed_at: "2023-10-15",
            },
            {
              id: "p2",
              title: "مستودعات الخليج اللوجستية",
              description:
                "توريد وتركيب مصاعد بضائع صناعية بحمولة 5 أطنان، مقاومة للصدأ والاستخدام الشاق.",
              image: "/images/dummy-warehouse.jpg",
              completed_at: "2024-01-20",
            },
            {
              id: "p3",
              title: "فندق النخيل الفاخر",
              description:
                "تحديث كامل لـ 6 مصاعد بانورامية وتركيب قطع غيار أصلية لضمان تجربة فاخرة للضيوف.",
              image: "/images/dummy-hotel.jpg",
              completed_at: "2023-12-01",
            },
          ]);
        }
      } catch (error) {
        console.error("Failed to fetch portfolio:", error);
        setProjects([]);
      } finally {
        setLoading(false);
      }
    };

    fetchProjects();
  }, []);

  if (loading) {
    return (
      <MarketingSection id="portfolio" tone="background">
        <div className="container-custom">
          <div className="mx-auto mb-14 flex max-w-3xl flex-col items-center gap-4 text-center">
            <SkeletonBlock className="h-7 w-32 rounded-full" />
            <SkeletonBlock className="h-10 w-72" />
            <SkeletonBlock className="h-5 w-96 max-w-full" />
          </div>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
              >
                <SkeletonBlock className="h-56 w-full rounded-none" />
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

  if (!projects.length) {
    return null;
  }

  const dateLocale = locale === "ar" ? "ar-EG" : "en-US";

  return (
    <MarketingSection id="portfolio" tone="background">
      <div className="container-custom">
        <MarketingHeading
          eyebrow={t.portfolio.badge}
          eyebrowIcon={Briefcase}
          title={t.portfolio.title}
          highlight={t.portfolio.titleHighlight}
          description={t.portfolio.description}
          className="mb-14"
        />

        <motion.div
          variants={revealContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
        >
          {projects.map((project) => (
            <motion.article
              key={project.id}
              variants={revealItem}
              className="hover-lift group flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm"
            >
              <Link href={`/portfolio/${project.id}`} className="block">
                {project.image ? (
                  <div className="relative h-56 w-full overflow-hidden bg-surface">
                    <Image
                      src={project.image}
                      alt={project.title}
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 flex items-end justify-between bg-gradient-to-t from-ink/70 via-transparent to-transparent p-4">
                      {project.completed_at && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/70 px-2.5 py-1 text-xs font-medium text-ink-foreground backdrop-blur-sm">
                          <CalendarDays className="size-3" />
                          {new Date(project.completed_at).toLocaleDateString(
                            dateLocale,
                            { year: "numeric", month: "short", day: "numeric" }
                          )}
                        </span>
                      )}
                      <span className="inline-flex size-9 items-center justify-center rounded-md bg-electric text-electric-foreground shadow-electric transition-transform duration-300 group-hover:scale-110">
                        <ExternalLink className="size-4" />
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex h-56 w-full items-center justify-center bg-engineered-grid text-primary/40">
                    <Briefcase className="size-12" />
                  </div>
                )}
              </Link>

              <div className="flex flex-1 flex-col p-6">
                <h3 className="mb-2 text-lg font-semibold leading-snug tracking-tight text-card-foreground transition-colors group-hover:text-primary">
                  {project.title}
                </h3>
                <p className="line-clamp-2 flex-grow text-sm leading-relaxed text-muted-foreground">
                  {project.description}
                </p>
                <Link
                  href={`/portfolio/${project.id}`}
                  className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary transition-all hover:gap-3"
                >
                  {t.portfolio.viewProject}
                  <ArrowLeft className="size-4 rtl:rotate-180" />
                </Link>
              </div>
            </motion.article>
          ))}
        </motion.div>
      </div>
    </MarketingSection>
  );
}
