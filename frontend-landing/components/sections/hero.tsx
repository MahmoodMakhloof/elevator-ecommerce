'use client';

import { useEffect, useState } from 'react';
import { getHeroSection } from '@/lib/api';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ArrowRight, Package, TrendingUp, Users } from 'lucide-react';

interface HeroData {
  id: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  cta_text?: string;
  cta_link?: string;
}

const stats = [
  { value: '250+', label: 'Certified Suppliers', icon: Users },
  { value: '12k+', label: 'SKUs Available', icon: Package },
  { value: '24h', label: 'Fulfillment SLA', icon: TrendingUp },
];

export function HeroSection() {
  const [hero, setHero] = useState<HeroData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHero = async () => {
      try {
        const data = await getHeroSection();
        setHero(data);
      } catch (error) {
        console.error('Failed to fetch hero section:', error);
        // Fallback default hero
        setHero({
          id: '1',
          title: 'Elevator Solutions for Modern Buildings',
          subtitle: 'Premium spare parts, professional maintenance, and expert consultation',
          cta_text: 'Explore Services',
          cta_link: '/marketplace',
        });
      } finally {
        setLoading(false);
      }
    };

    fetchHero();
  }, []);

  if (loading) {
    return (
      <div className="relative min-h-[90vh] bg-gradient-to-br from-blue-50 via-white to-blue-50 dark:from-blue-950/20 dark:via-gray-900 dark:to-blue-950/20">
        <div className="container-custom py-20 md:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <div className="h-12 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-3/4" />
              <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-full" />
              <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-5/6" />
              <div className="h-14 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-48" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="relative min-h-[90vh] bg-gradient-to-br from-blue-50 via-white to-blue-50 dark:from-blue-950/20 dark:via-gray-900 dark:to-blue-950/20 overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute top-1/2 -left-40 w-80 h-80 bg-blue-300/10 rounded-full blur-3xl" />
      </div>

      <div className="container-custom relative z-10 py-20 md:py-32">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          {/* Content */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="space-y-8"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
            >
              <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-4">
                B2B Elevator Marketplace
              </p>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold leading-tight bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 dark:from-white dark:via-gray-100 dark:to-white bg-clip-text text-transparent">
                {hero?.title || 'Elevator Solutions for Modern Buildings'}
              </h1>
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-lg md:text-xl text-muted-foreground leading-relaxed"
            >
              {hero?.subtitle || 'Premium spare parts, professional maintenance, and expert consultation'}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="flex flex-wrap gap-4"
            >
              <a
                href={hero?.cta_link || '/marketplace'}
                className="group inline-flex items-center gap-2 px-8 py-4 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-all duration-200 font-semibold shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 hover:-translate-y-0.5"
              >
                {hero?.cta_text || 'Get Started'}
                <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
              </a>
              <a
                href="/marketplace"
                className="inline-flex items-center gap-2 px-8 py-4 border-2 border-border bg-white/50 dark:bg-gray-900/50 backdrop-blur-sm text-foreground rounded-xl hover:bg-white dark:hover:bg-gray-900 transition-all duration-200 font-semibold hover:-translate-y-0.5"
              >
                Browse Catalog
              </a>
            </motion.div>

            {/* Stats */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="grid grid-cols-3 gap-4 pt-8"
            >
              {stats.map((stat, index) => {
                const Icon = stat.icon;
                return (
                  <div key={index} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-primary" />
                      <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                  </div>
                );
              })}
            </motion.div>
          </motion.div>

          {/* Image/Visual */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="relative"
          >
            {hero?.imageUrl ? (
              <div className="relative h-[500px] lg:h-[600px] rounded-2xl overflow-hidden shadow-2xl">
                <Image
                  src={hero.imageUrl}
                  alt="Hero"
                  fill
                  className="object-cover"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
              </div>
            ) : (
              <div className="relative h-[500px] lg:h-[600px] rounded-2xl overflow-hidden glass-panel">
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center space-y-4 p-8">
                    <div className="w-32 h-32 mx-auto bg-primary/10 rounded-3xl flex items-center justify-center">
                      <Package className="h-16 w-16 text-primary" />
                    </div>
                    <p className="text-lg font-semibold text-muted-foreground">
                      Trusted by leading construction companies
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Floating card */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.5 }}
              className="absolute -bottom-6 -left-6 glass-panel rounded-xl p-6 shadow-xl"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary/15 rounded-xl flex items-center justify-center">
                  <TrendingUp className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">98%</p>
                  <p className="text-sm text-muted-foreground">Satisfaction Rate</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
