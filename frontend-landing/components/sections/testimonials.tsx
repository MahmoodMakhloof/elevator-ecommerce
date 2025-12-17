"use client";

import { useEffect, useState } from "react";
import { getClients } from "@/lib/api";
import { motion } from "framer-motion";
import { Users } from "lucide-react";

interface Client {
  id: string;
  name: string;
  logo?: string;
}

// Variants for staggered entry animation (matching previous sections)
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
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
      type: "spring",
      stiffness: 100,
      damping: 12,
    },
  },
};

export function TestimonialsSection() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const data = await getClients();
        if (Array.isArray(data) && data.length > 0) {
          setClients(data.slice(0, 5));
        } else {
          setClients([
            {
              id: "1",
              name: "شركة الأهرام للمقاولات",
              logo: "/logos/client1.png",
            },
            {
              id: "2",
              name: "مجموعة النيل العقارية",
              logo: "/logos/client2.png",
            },
            {
              id: "3",
              name: "شركة الخليج للتطوير",
              logo: "/logos/client3.png",
            },
            { id: "4", name: "مؤسسة المستقبل", logo: "/logos/client4.png" },
            {
              id: "5",
              name: "الشركة العربية للتطوير",
              logo: "/logos/client5.png",
            },
          ]);
        }
      } catch (error) {
        console.error("Failed to fetch clients:", error);
        setClients([
          {
            id: "1",
            name: "شركة الأهرام للمقاولات",
            logo: "/logos/client1.png",
          },
          {
            id: "2",
            name: "مجموعة النيل العقارية",
            logo: "/logos/client2.png",
          },
          { id: "3", name: "شركة الخليج للتطوير", logo: "/logos/client3.png" },
          { id: "4", name: "مؤسسة المستقبل", logo: "/logos/client4.png" },
          {
            id: "5",
            name: "الشركة العربية للتطوير",
            logo: "/logos/client5.png",
          },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchClients();
  }, []);

  if (loading) {
    // 🚀 Loading state adapted for dark theme
    return (
      <section className="py-20 bg-dark-accent">
        <div className="container-custom">
          <div className="text-center mb-12">
            <div className="h-8 bg-white/10 animate-pulse rounded-lg w-64 mx-auto" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="p-8 bg-white/5 border border-white/10 rounded-3xl shadow-xl flex items-center justify-center min-h-[140px]"
              >
                <div className="h-20 w-32 bg-white/10 animate-pulse rounded-lg" />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!clients.length) {
    return null;
  }

  return (
    // 🚀 التغيير 1: استخدام خلفية داكنة متناوبة (dark-accent)
    <section id="testimonials" className="py-20 bg-dark-accent font-arabic">
      <div className="container-custom">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="text-center mb-16"
        >
          {/* 🚀 التغيير 2: تعريب وتنسيق العناوين (مطابقة للـ Hero) */}
          <motion.p
            variants={itemVariants}
            className="text-sm uppercase tracking-widest text-primary font-bold mb-2 inline-flex items-center gap-2"
          >
            <Users className="w-4 h-4" />
            شركاؤنا
          </motion.p>
          <motion.h2
            variants={itemVariants}
            className="text-4xl md:text-5xl lg:text-6xl font-extrabold mb-4 text-white leading-snug"
          >
            <span className="text-primary">عملاؤنا</span> ومن نخدمهم
          </motion.h2>
          <motion.p
            variants={itemVariants}
            className="text-lg text-slate-400 max-w-3xl mx-auto"
          >
            نفخر بخدمة أفضل الشركات والمؤسسات في مصر والشرق الأوسط.
          </motion.p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6"
        >
          {clients.map((client) => (
            <motion.div
              key={client.id}
              variants={itemVariants}
              className="group p-8 rounded-3xl border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl shadow-black/30 transition-all duration-300 hover:border-primary/40 hover:shadow-primary/20 hover:-translate-y-1 flex items-center justify-center min-h-[140px]"
            >
              {client.logo ? (
                <img
                  src={client.logo}
                  alt={client.name}
                  className="max-w-full max-h-20 object-contain filter drop-shadow-[0_0_12px_rgba(255,255,255,0.12)] transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="text-center">
                  <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center border border-primary/40 shadow-lg shadow-primary/20 mx-auto mb-2">
                    <span className="text-primary font-extrabold text-2xl">
                      {client.name.charAt(0)}
                    </span>
                  </div>
                  <p className="font-bold text-white text-sm">{client.name}</p>
                </div>
              )}
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
