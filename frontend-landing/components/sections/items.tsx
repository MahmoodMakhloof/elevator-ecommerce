'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';

type Item = {
  id: string;
  name: string;
  image?: string;
  price?: number;
  sku?: string;
};

interface ItemsSectionProps {
  locale?: string;
}

export function ItemsSection({ locale = 'ar' }: ItemsSectionProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchItems = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://montralifts.com/api/v1';
        const res = await fetch(`${apiUrl}/client/items?limit=8`, {
          headers: {
            'Content-Type': 'application/json',
          },
        });
        
        if (!res.ok) {
          console.error('Failed to fetch items:', res.status);
          setItems([]);
          setLoading(false);
          return;
        }

        const data = await res.json();
        
        // Handle paginated response structure
        const itemsArray = data.items || data.data || data;
        
        if (Array.isArray(itemsArray) && itemsArray.length > 0) {
          setItems(
            itemsArray.slice(0, 8).map((i: any) => ({
              id: i.id,
              name: i.name || i.title,
              image: i.images?.[0]?.url || i.image || i.images?.[0],
              price: i.clientPrice || i.price,
              sku: i.sku,
            }))
          );
        } else {
          setItems([]);
        }
      } catch (e) {
        console.error('Error fetching items:', e);
        setItems([]);
      } finally {
        setLoading(false);
      }
    };
    fetchItems();
  }, []);

  return (
    <section id="items" className="section-padding bg-gradient-to-b from-background to-background">
      <div className="container-custom">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">Featured Items</p>
            <h2 className="text-3xl md:text-4xl font-bold">Popular Spare Parts</h2>
          </div>
          <Link href="/marketplace" className="text-primary hover:text-primary/80 font-semibold">View All</Link>
        </div>

        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="p-4 rounded-2xl border border-border bg-card">
                <div className="h-40 bg-accent/20 rounded-xl animate-pulse" />
                <div className="h-5 bg-accent/20 rounded-lg mt-4 w-3/4 animate-pulse" />
                <div className="h-4 bg-accent/20 rounded-lg mt-2 w-1/3 animate-pulse" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-lg">No items available at the moment.</p>
            <Link href="/marketplace" className="mt-4 inline-block text-primary hover:underline">
              Browse Marketplace
            </Link>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="grid md:grid-cols-2 lg:grid-cols-4 gap-6"
          >
            {items.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: idx * 0.05 }}
                className="group p-4 rounded-2xl border border-border bg-card hover:border-primary/40 hover:shadow-xl transition-all"
              >
                <div className="relative h-40 w-full overflow-hidden rounded-xl bg-primary/5">
                  {item.image ? (
                    <img src={item.image} alt={item.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">No image</div>
                  )}
                </div>
                <h3 className="mt-4 font-semibold line-clamp-2">{item.name}</h3>
                <Link href={`/marketplace`} className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90">View Details</Link>
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>
    </section>
  );
}
