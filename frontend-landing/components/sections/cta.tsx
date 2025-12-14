'use client';

import { motion } from 'framer-motion';
import { ArrowRight, Mail, Phone } from 'lucide-react';

interface CTASectionProps {
  variant?: 'default' | 'dark' | 'featured' | 'final';
}

export function CTASection({ variant = 'default' }: CTASectionProps) {
  const bgClass = {
    default: 'bg-gradient-to-br from-blue-600 via-blue-700 to-blue-600',
    dark: 'bg-gradient-to-r from-primary/5 to-primary/10 border border-primary/20',
    featured: 'bg-gradient-to-r from-primary to-primary/80',
    final: 'bg-gradient-to-br from-primary/10 via-background to-primary/5 border border-primary/20',
  }[variant];

  const titleClass = {
    default: 'text-white',
    dark: 'text-foreground',
    featured: 'text-primary-foreground',
    final: 'text-foreground',
  }[variant];

  return (
    <section id="contact" className={`section-padding relative overflow-hidden ${bgClass}`}>
      {/* Background gradient */}
      {variant === 'default' && <div className="absolute inset-0 bg-gradient-to-br from-blue-600 via-blue-700 to-blue-600" />}
      
      {/* Decorative elements */}
      {variant === 'default' && <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-white/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-white/10 rounded-full blur-3xl" />
      </div>}

      <div className="container-custom relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-4xl mx-auto"
        >
          {variant !== 'final' && <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-4">
            {variant === 'featured' ? 'Special Offer' : 'Get Started Today'}
          </p>}
          <h2 className={`text-3xl md:text-4xl lg:text-5xl font-bold ${titleClass} mb-6`}>
            {variant === 'dark' && 'احسب احتياجاتك'}
            {variant === 'featured' && 'حل واحد لكل احتياجات المصاعد'}
            {variant === 'final' && 'اتصل بنا اليوم'}
            {variant === 'default' && 'Ready to Transform Your Elevator Operations?'}
          </h2>
          <p className={`text-lg md:text-xl ${variant === 'default' ? 'text-blue-50' : 'text-muted-foreground'} mb-10 max-w-2xl mx-auto leading-relaxed`}>
            {variant === 'default' && 'Join hundreds of businesses that trust us for their elevator parts and maintenance needs. Get competitive quotes from verified suppliers today.'}
            {variant !== 'default' && 'تواصل معنا اليوم واحصل على استشارة مجانية من خبرائنا المتخصصين'}
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
            <motion.a
              href="/marketplace"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="group inline-flex items-center gap-2 px-8 py-4 bg-white text-primary rounded-xl hover:bg-blue-50 transition-all duration-200 font-semibold shadow-xl hover:shadow-2xl"
            >
              Browse Marketplace
              <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
            </motion.a>
            <motion.a
              href="mailto:info@montralifts.com"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="group inline-flex items-center gap-2 px-8 py-4 border-2 border-white text-white rounded-xl hover:bg-white/10 transition-all duration-200 font-semibold backdrop-blur-sm"
            >
              <Mail className="h-5 w-5" />
              Contact Sales
            </motion.a>
          </div>

          {/* Contact Info Cards */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="grid sm:grid-cols-2 gap-4 max-w-2xl mx-auto"
          >
            <div className="glass-panel rounded-xl p-6 text-left">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
                  <Mail className="h-5 w-5 text-white" />
                </div>
                <div>
                  <p className="text-xs text-blue-100 uppercase tracking-wide">Email Us</p>
                  <p className="text-white font-semibold">info@montralifts.com</p>
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-xl p-6 text-left">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
                  <Phone className="h-5 w-5 text-white" />
                </div>
                <div>
                  <p className="text-xs text-blue-100 uppercase tracking-wide">Call Us</p>
                  <p className="text-white font-semibold">+20 XXX XXX XXXX</p>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
