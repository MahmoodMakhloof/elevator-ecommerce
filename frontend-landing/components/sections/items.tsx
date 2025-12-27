"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { ArrowLeft, Package, ShoppingCart } from "lucide-react";

type Item = {
  id: string;
  name: string;
  description?: string;
  image?: string;
  sku?: string;
};

// Variants for staggered entry animation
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
  hidden: { opacity: 0, y: 50, scale: 0.9 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 100,
      damping: 15,
    },
  },
};

export function ItemsSection() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchItems = async () => {
      // ... (Fetching logic remains the same)
      try {
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || "https://montralifts.com/api/v1";
        const res = await fetch(`${apiUrl}/client/items?limit=10`, {
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (!res.ok) {
          console.error("Failed to fetch items:", res.status);
          throw new Error("Failed to fetch");
        }

        const data = await res.json();

        const itemsArray = data.items || data.data || data;

        if (Array.isArray(itemsArray) && itemsArray.length > 0) {
          setItems(
            itemsArray.slice(0, 10).map((i: any) => ({
              id: i.id,
              name: i.name || i.title,
              description: i.description || i.descriptionAr || "",
              image: i.images?.[0]?.url || i.image || i.images?.[0],
              sku: i.sku,
            }))
          );
        } else {
          setItems([]);
        }
      } catch (e) {
        console.error("Error fetching items:", e);
        // 🚀 بيانات وهمية للـ Demo/Fallback
        setItems([
          {
            id: "1",
            name: "وحدة تحكم ذكية (PLC)",
            description: "نظام تحكم متقدم للمصاعد الحديثة",
            image: "/images/plc-controller.jpg",
            sku: "MC-101",
          },
          {
            id: "2",
            name: "حساس نهاية الشوط عالي الدقة",
            description: "حساس موثوق لتحديد موقع الكابينة",
            image: "/images/sensor.jpg",
            sku: "LS-330",
          },
          {
            id: "3",
            name: "بكرة سحب فولاذية مقواة",
            description: "بكرة متينة لنقل الحمل بكفاءة",
            image: "/images/pulley.jpg",
            sku: "RW-400",
          },
          {
            id: "4",
            name: "جهاز إنذار الحريق للمصاعد",
            description: "نظام إنذار ذكي للسلامة",
            image: "/images/alarm.jpg",
            sku: "FA-100",
          },
        ]);
      } finally {
        setLoading(false);
      }
    };
    fetchItems();
  }, []);

  return (
    // استخدام bg-darker-bg أو bg-dark-accent
    <section id="items" className="py-20 bg-darker-bg font-arabic">
      <div className="container-custom">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-12">
          {/* 🚀 التغيير 1: تعريب وتنسيق العناوين */}
          <div>
            <p className="text-sm uppercase tracking-widest text-primary font-bold mb-2 inline-flex items-center gap-2">
              <Package className="w-4 h-4" />
              منتجات مميزة
            </p>
            <h2 className="text-4xl md:text-5xl font-extrabold text-white leading-snug">
              أشهر <span className="text-primary">قطع الغيار</span> المتاحة
            </h2>
          </div>
          {/* زر عرض الكل بتصميم متوافق */}
          <Link
            href="/marketplace"
            className="mt-6 sm:mt-0 px-6 py-3 bg-white/5 text-white border border-white/10 rounded-xl hover:bg-white/10 transition-all font-semibold flex items-center gap-2 group"
          >
            عرض السوق كاملاً
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          </Link>
        </div>

        {loading ? (
          <div className="overflow-x-auto pb-2">
            <div className="grid grid-flow-col auto-cols-[minmax(240px,1fr)] gap-6 min-w-full">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="p-4 rounded-3xl border border-white/10 bg-white/5 shadow-xl min-w-[240px]"
                >
                  <div className="h-48 bg-white/10 rounded-xl animate-pulse" />
                  <div className="h-6 bg-white/10 rounded-lg mt-4 w-3/4 animate-pulse" />
                  <div className="h-4 bg-white/10 rounded-lg mt-2 w-1/3 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <p className="text-xl">لا تتوفر منتجات حاليًا.</p>
            <Link
              href="/marketplace"
              className="mt-4 inline-block px-6 py-3 bg-primary text-white rounded-xl hover:bg-primary/90 transition-colors font-semibold"
            >
              تصفح السوق
            </Link>
          </div>
        ) : (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="overflow-x-auto pb-2"
          >
            <div className="grid grid-flow-col auto-cols-[minmax(260px,1fr)] gap-6 min-w-full">
              {items.map((item) => (
                <motion.div
                  key={item.id}
                  variants={itemVariants}
                  // 🚀 التغيير 2: تصميم بطاقة المنتج (Glassmorphism + Glow)
                  className="group p-5 rounded-3xl border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl shadow-black/30 transition-all duration-300 hover:border-primary/40 hover:shadow-primary/20 cursor-pointer flex flex-col h-full min-w-[260px]"
                >
                  <Link
                    href={`/marketplace/items/${item.id}`}
                    className="block h-full"
                  >
                    {/* منطقة الصورة */}
                    <div className="relative h-48 w-full overflow-hidden rounded-xl bg-primary/5 border border-white/10">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500">
                          لا توجد صورة
                        </div>
                      )}
                    </div>

                    {/* المحتوى */}
                    <div className="flex-grow mt-4">
                      <h3 className="text-xl font-bold text-white line-clamp-2 transition-colors group-hover:text-primary leading-tight">
                        {item.name}
                      </h3>
                      {item.description && (
                        <p className="text-sm text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      )}
                      {item.sku && (
                        <p className="text-xs text-slate-500 mt-1">
                          كود المنتج:{" "}
                          <span className="font-mono text-primary/80">
                            {item.sku}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between">
                      <span className="text-sm text-slate-400">اشترِ الآن</span>
                      <span
                        className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white border border-primary/20 transition-colors group-hover:bg-primary/90"
                        aria-label="اشترِ الآن"
                      >
                        <ShoppingCart className="h-5 w-5" />
                      </span>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </section>
  );
}
