"use client";

import { useEffect, useState } from "react";
import { getClients } from "@/lib/api";
import { motion } from "framer-motion";
import { Users } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  MarketingSection,
  MarketingHeading,
  AmbientGlow,
  SkeletonBlock,
  revealContainer,
  revealItem,
} from "./_marketing-kit";

interface Client {
  id: string;
  name: string;
  logo?: string;
}

const fallbackClients: Client[] = [
  { id: "1", name: "شركة الأهرام للمقاولات", logo: "/logos/client1.png" },
  { id: "2", name: "مجموعة النيل العقارية", logo: "/logos/client2.png" },
  { id: "3", name: "شركة الخليج للتطوير", logo: "/logos/client3.png" },
  { id: "4", name: "مؤسسة المستقبل", logo: "/logos/client4.png" },
  { id: "5", name: "الشركة العربية للتطوير", logo: "/logos/client5.png" },
];

export function TestimonialsSection() {
  const { t } = useI18n();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const data = await getClients();
        if (Array.isArray(data) && data.length > 0) {
          setClients(data.slice(0, 5));
        } else {
          setClients(fallbackClients);
        }
      } catch (error) {
        console.error("Failed to fetch clients:", error);
        setClients(fallbackClients);
      } finally {
        setLoading(false);
      }
    };

    fetchClients();
  }, []);

  if (loading) {
    return (
      <MarketingSection id="testimonials" tone="surface">
        <div className="container-custom">
          <div className="mx-auto mb-14 flex max-w-3xl flex-col items-center gap-4 text-center">
            <SkeletonBlock className="h-7 w-32 rounded-full" />
            <SkeletonBlock className="h-10 w-72" />
            <SkeletonBlock className="h-5 w-96 max-w-full" />
          </div>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="flex min-h-[140px] items-center justify-center rounded-lg border border-border bg-card p-8 shadow-sm"
              >
                <SkeletonBlock className="h-16 w-28 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </MarketingSection>
    );
  }

  if (!clients.length) {
    return null;
  }

  return (
    <MarketingSection id="testimonials" tone="surface">
      <AmbientGlow />

      <div className="container-custom relative z-10">
        <MarketingHeading
          eyebrow={t.testimonials.badge}
          eyebrowIcon={Users}
          title={t.testimonials.title}
          highlight={t.testimonials.titleHighlight}
          description={t.testimonials.description}
          className="mb-14"
        />

        <motion.div
          variants={revealContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5"
        >
          {clients.map((client) => (
            <motion.div
              key={client.id}
              variants={revealItem}
              className="hover-lift group flex min-h-[140px] items-center justify-center rounded-lg border border-border bg-card p-8 shadow-sm"
            >
              {client.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={client.logo}
                  alt={client.name}
                  className="max-h-16 max-w-full object-contain opacity-80 grayscale transition-all duration-300 group-hover:opacity-100 group-hover:grayscale-0"
                />
              ) : (
                <div className="text-center">
                  <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full border border-electric/20 bg-electric/10">
                    <span className="text-2xl font-bold text-electric">
                      {client.name.charAt(0)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-card-foreground">
                    {client.name}
                  </p>
                </div>
              )}
            </motion.div>
          ))}
        </motion.div>
      </div>
    </MarketingSection>
  );
}
