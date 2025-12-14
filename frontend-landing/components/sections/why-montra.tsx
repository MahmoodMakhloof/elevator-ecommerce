'use client';

import { motion } from 'framer-motion';
import { CheckCircle, Award, Users, Zap } from 'lucide-react';

interface WhyMontraSectionProps {
  locale?: 'ar' | 'en';
}

export function WhyMontraSection({ locale = 'ar' }: WhyMontraSectionProps) {
  const isArabic = locale === 'ar';

  const reasons = [
    {
      icon: Award,
      ar: 'خبرة معترف بها',
      en: 'Recognized Expertise',
      arDesc: 'سنوات من العمل المباشر وسمعة قوية في السوق',
      enDesc: 'Years of hands-on experience and strong market reputation',
    },
    {
      icon: Zap,
      ar: 'سرعة التسليم',
      en: 'Fast Delivery',
      arDesc: 'قطع غيار ومصاعد بأسرع وقت ممكن',
      enDesc: 'Spare parts and elevators delivered quickly',
    },
    {
      icon: Users,
      ar: 'دعم 24/7',
      en: '24/7 Support',
      arDesc: 'فريق متخصص جاهز لمساعدتك في أي وقت',
      enDesc: 'Specialized team ready to help anytime',
    },
    {
      icon: CheckCircle,
      ar: 'ضمان الجودة',
      en: 'Quality Assured',
      arDesc: 'كل منتج يمر بفحوصات صارمة',
      enDesc: 'Every product passes strict quality checks',
    },
  ];

  return (
    <section className="section-padding bg-background">
      <div className="container-custom">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-12"
        >
          <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">
            {isArabic ? 'لماذا مونترا' : 'Why Montra'}
          </p>
          <h2 className="text-3xl md:text-4xl font-bold">
            {isArabic ? 'ما الذي يميزنا' : 'What Sets Us Apart'}
          </h2>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {reasons.map((reason, idx) => {
            const Icon = reason.icon;
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: idx * 0.1 }}
                className="p-6 border border-border rounded-lg bg-card/50 hover:border-primary/40 hover:bg-card transition-all group"
              >
                <Icon className="h-12 w-12 text-primary mb-4 group-hover:scale-110 transition-transform" />
                <h3 className="font-bold text-lg mb-2">
                  {isArabic ? reason.ar : reason.en}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {isArabic ? reason.arDesc : reason.enDesc}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
