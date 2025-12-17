"use client";

import { motion } from "framer-motion";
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

interface CTASectionProps {
  variant?: "featured" | "final";
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", damping: 12, stiffness: 100 },
  },
};

export function CTASection({ variant = "final" }: CTASectionProps) {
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

  // 🎯 تخصيص المحتوى بناءً على الـ Variant لتحسين السيو وتجربة المستخدم
  const content = {
    badge: isFeatured ? "تحديث وتطوير" : "اتصل الآن",
    badgeIcon: isFeatured ? (
      <Settings className="w-4 h-4" />
    ) : (
      <Rocket className="w-4 h-4" />
    ),
    title: isFeatured
      ? "هل تبحث عن أفضل قطع غيار المصاعد الإيطالية؟"
      : "مونترا للمصاعد.. شريكك الموثوق في شيراتون وكافة أنحاء مصر",
    subtitle: isFeatured
      ? "تصفح متجرنا الآن واحصل على تشكيلة واسعة من المواتير، الكنترولات، وأبواب المصاعد بأسعار تنافسية وضمان حقيقي."
      : "نحن هنا لضمان أمانك. تواصل معنا للحصول على استشارة فنية مجانية أو لطلب فريق الصيانة الطارئة فوراً.",
    primaryBtn: isFeatured ? "تصفح متجر قطع الغيار" : "اطلب صيانة فورية",
    secondaryBtn: isFeatured ? "خدماتنا الهندسية" : "راسلنا على واتساب",
    primaryLink: isFeatured
      ? "/marketplace"
      : `tel:${settings["company.phone"] || ""}`,
    secondaryLink: isFeatured
      ? "/services"
      : `https://wa.me/${settings["social.whatsapp"]?.replace(/\D/g, "")}`,
  };

  return (
    <section
      id={isFeatured ? "shop-cta" : "contact"}
      className={`section-padding relative overflow-hidden ${
        isFeatured ? "bg-white/5" : "bg-darker-bg"
      } font-arabic`}
    >
      {/* تأثير التوهج - الوان مختلفة للتمييز البصري */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div
          className={`absolute top-0 left-1/4 w-1/3 h-1/2 ${
            isFeatured ? "bg-blue-600/10" : "bg-primary/10"
          } rounded-full blur-[100px] opacity-50`}
        />
        <div className="absolute bottom-0 right-1/4 w-1/3 h-1/2 bg-purple-600/10 rounded-full blur-[100px] opacity-40" />
      </div>

      <div className="container-custom relative z-10">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="text-center max-w-5xl mx-auto"
        >
          {/* Badge */}
          <motion.p
            variants={itemVariants}
            className="text-sm uppercase tracking-widest text-primary font-bold mb-4 inline-flex items-center gap-2 bg-primary/10 px-4 py-1 rounded-full"
          >
            {content.badgeIcon}
            {content.badge}
          </motion.p>

          {/* العنوان الرئيسي */}
          <motion.h2
            variants={itemVariants}
            className="text-3xl md:text-5xl lg:text-6xl font-extrabold text-white mb-6 leading-tight tracking-tight"
          >
            {content.title}
          </motion.h2>

          {/* الوصف */}
          <motion.p
            variants={itemVariants}
            className="text-lg md:text-xl text-slate-400 mb-10 max-w-3xl mx-auto leading-relaxed"
          >
            {content.subtitle}
          </motion.p>

          {/* الأزرار الديناميكية */}
          <motion.div
            variants={itemVariants}
            className="flex flex-col sm:flex-row gap-5 justify-center mb-16"
          >
            <motion.a
              href={content.primaryLink}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="w-full sm:w-auto px-10 py-4 bg-primary text-white rounded-2xl font-bold shadow-2xl shadow-primary/40 flex items-center justify-center gap-3 group transition-all duration-300"
            >
              {content.primaryBtn}
              <ArrowLeft className="h-5 w-5 group-hover:-translate-x-1 transition-transform" />
            </motion.a>

            <motion.a
              href={content.secondaryLink}
              target={!isFeatured ? "_blank" : "_self"}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="w-full sm:w-auto px-10 py-4 bg-white/5 text-white border border-white/20 rounded-2xl font-semibold backdrop-blur-lg flex items-center justify-center gap-3 transition-all duration-300 hover:bg-white/10"
            >
              {isFeatured ? (
                <ArrowRight className="h-5 w-5" />
              ) : (
                <MessageCircle className="h-5 w-5 text-green-400" />
              )}
              {content.secondaryBtn}
            </motion.a>
          </motion.div>

          {/* تظهر بطاقات الاتصال فقط في النسخة النهائية "final" لتركيز التحويل */}
          {!isFeatured && (
            <motion.div
              variants={containerVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.5 }}
              className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-4xl mx-auto"
            >
              <ContactCard
                href={`mailto:${
                  settings["company.email"] || "info@montralifts.com"
                }`}
                icon={<Mail className="h-6 w-6" />}
                label="راسلنا عبر البريد"
                value={settings["company.email"] || "info@montralifts.com"}
              />
              <ContactCard
                href={`tel:${settings["company.phone"] || "+201016180477"}`}
                icon={<Phone className="h-6 w-6" />}
                label="اتصال مباشر"
                value={settings["company.phone"] || "01016180477"}
              />
              {settings["social.whatsapp"] && (
                <ContactCard
                  href={`https://wa.me/${settings["social.whatsapp"].replace(
                    /\D/g,
                    ""
                  )}`}
                  icon={<MessageCircle className="h-6 w-6" />}
                  label="تحدث معنا"
                  value="WhatsApp"
                  isWhatsapp
                />
              )}
            </motion.div>
          )}
        </motion.div>
      </div>
    </section>
  );
}

// مكون فرعي للبطاقات لتقليل تكرار الكود
function ContactCard({ href, icon, label, value, isWhatsapp = false }: any) {
  return (
    <motion.a
      href={href}
      variants={itemVariants}
      className={`p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-right transition-all duration-300 flex items-center gap-4 group cursor-pointer hover:border-primary/40 hover:shadow-xl ${
        isWhatsapp ? "hover:shadow-green-400/10" : "hover:shadow-primary/10"
      }`}
    >
      <div
        className={`flex-shrink-0 p-3 rounded-xl bg-primary/20 text-primary border border-primary/40 shadow-inner`}
      >
        {icon}
      </div>
      <div className="text-right overflow-hidden">
        <p className="text-sm text-slate-400">{label}</p>
        <p className="text-base text-white font-semibold truncate group-hover:text-primary transition-colors">
          {value}
        </p>
      </div>
    </motion.a>
  );
}
