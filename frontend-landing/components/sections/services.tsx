'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { getServices } from '@/lib/api';
import { motion } from 'framer-motion';
import {
  Wrench,
  Package,
  HeadphonesIcon,
  Shield,
  Truck,
  ClipboardCheck,
  Zap, // Icon for section title
  ArrowLeft
} from 'lucide-react';

interface Service {
  id: string;
  title: string;
  description: string;
  icon?: string;
  image?: string;
}

const defaultIcons = [Wrench, Package, HeadphonesIcon, Shield, Truck, ClipboardCheck];

// Updated item variants to use 'spring' for better feel
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 50, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 100,
      damping: 12,
    },
  },
};

export function ServicesSection() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const data = await getServices();
        if (Array.isArray(data) && data.length > 0) {
          setServices(data);
        } else {
          // No services available from API
          setServices([]);
        }
      } catch (error) {
        console.error('Failed to fetch services:', error);
        setServices([]);
      } finally {
        setLoading(false);
      }
    };

    fetchServices();
  }, []);

  if (loading) {
    // Loading state adapted for dark theme
    return (
        <section className="py-20 bg-darker-bg">
            <div className="container-custom">
                <div className="text-center mb-16">
                    <div className="h-8 bg-white/10 animate-pulse rounded-lg w-48 mx-auto mb-4" />
                    <div className="h-6 bg-white/10 animate-pulse rounded-lg w-96 mx-auto" />
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                        <div key={i} className="p-8 bg-white/5 border border-white/10 rounded-3xl shadow-xl">
                            <div className="h-14 w-14 bg-white/10 animate-pulse rounded-xl mb-4" />
                            <div className="h-6 bg-white/10 animate-pulse rounded-lg w-3/4 mb-3" />
                            <div className="h-4 bg-white/10 animate-pulse rounded-lg w-full mb-2" />
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
  }

  if (!services.length) {
    return null;
  }

  return (
    // الخلفية: استخدام bg-darker-bg للتناغم
    <section id="services" className="py-20 bg-darker-bg font-arabic">
      <div className="container-custom">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="text-center mb-16"
        >
          {/* العناوين: تصميم مطابق للـ Hero */}
          <motion.p
            variants={itemVariants}
            className="text-sm uppercase tracking-widest text-primary font-bold mb-2 inline-flex items-center gap-2"
          >
            <Zap className="w-4 h-4" />
            خدماتنا
          </motion.p>
          <motion.h2
            variants={itemVariants}
            className="text-4xl md:text-5xl lg:text-6xl font-extrabold mb-4 text-white leading-snug"
          >
            حلول مصاعد <span className="text-primary">احترافية</span>
          </motion.h2>
          <motion.p
            variants={itemVariants}
            className="text-lg text-slate-400 max-w-3xl mx-auto"
          >
            باقة متكاملة من الخدمات لضمان عمل مصاعدكم بكفاءة وأمان تام.
          </motion.p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="grid md:grid-cols-2 lg:grid-cols-3 gap-8"
        >
          {services.map((service, index) => {
            const IconComponent = defaultIcons[index % defaultIcons.length];
            const hasImage = Boolean(service.image);

            return (
              <motion.div
                key={service.id}
                variants={itemVariants}
                className="group relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl shadow-black/30 transition-all duration-300 hover:border-primary/40 hover:shadow-primary/20 hover:-translate-y-1 flex flex-col h-full cursor-pointer p-6"
              >
                <div className="relative w-full h-48 mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-primary/15 via-white/5 to-white/0 border border-white/5">
                  {hasImage ? (
                    <Image
                      src={service.image as string}
                      alt={service.title}
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                      sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-primary/80">
                      <IconComponent className="h-12 w-12" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent" />
                </div>

                <div className="flex-1 flex flex-col relative px-2 pb-4">
                  <h3 className="text-xl font-bold mb-3 text-white group-hover:text-primary transition-colors font-arabic leading-snug">
                    {service.title}
                  </h3>

                  <p className="text-slate-400 leading-relaxed text-sm font-arabic flex-grow">
                    {service.description}
                  </p>

                  <div className="mt-4 pt-4 border-t border-white/10 flex justify-start opacity-70 group-hover:opacity-100 transition-opacity duration-300">
                    <span className="inline-flex items-center gap-2 text-primary font-bold transition-all group-hover:gap-3 text-sm">
                        اكتشف المزيد
                        <ArrowLeft className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>

        {/* CTA at bottom of services (Glow Button) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="text-center mt-16"
        >
          <a
            href="/marketplace"
            className="group inline-flex items-center gap-3 px-8 py-4 bg-primary text-white rounded-2xl font-bold shadow-2xl shadow-primary/40 transition-all duration-300 hover:shadow-primary/60 transform ring-4 ring-primary/20 hover:ring-primary/40 hover:scale-[1.02] active:scale-100"
          >
            تصفح حلولنا الكاملة
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          </a>
        </motion.div>
      </div>
    </section>
  );
}