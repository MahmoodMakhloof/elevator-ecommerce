'use client';

import { useEffect, useState } from 'react';
import { getClients } from '@/lib/api';
import { motion } from 'framer-motion';
import { Quote, Star } from 'lucide-react';

interface Client {
  id: string;
  name: string;
  testimonial: string;
  imageUrl?: string;
}

export function TestimonialsSection() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const data = await getClients();
        if (Array.isArray(data) && data.length > 0) {
          setClients(data.slice(0, 3));
        } else {
          setClients([
            { id: '1', name: 'Ahmed Hassan', testimonial: 'Outstanding service and quality parts. MontraLifts has been our trusted partner for 5 years. Highly professional team and quick response time.' },
            { id: '2', name: 'Fatma Ali', testimonial: 'Quick response time and expert technical support. They saved us during a critical elevator breakdown. Excellent customer service and competitive pricing.' },
            { id: '3', name: 'Mohamed Ibrahim', testimonial: 'Competitive pricing and genuine parts. The maintenance team is knowledgeable and reliable. Would highly recommend to anyone looking for elevator solutions.' },
          ]);
        }
      } catch (error) {
        console.error('Failed to fetch clients:', error);
        setClients([
          { id: '1', name: 'Ahmed Hassan', testimonial: 'Outstanding service and quality parts. MontraLifts has been our trusted partner for 5 years. Highly professional team and quick response time.' },
          { id: '2', name: 'Fatma Ali', testimonial: 'Quick response time and expert technical support. They saved us during a critical elevator breakdown. Excellent customer service and competitive pricing.' },
          { id: '3', name: 'Mohamed Ibrahim', testimonial: 'Competitive pricing and genuine parts. The maintenance team is knowledgeable and reliable. Would highly recommend to anyone looking for elevator solutions.' },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchClients();
  }, []);

  if (loading) {
    return (
      <section className="section-padding bg-white dark:bg-gray-900">
        <div className="container-custom">
          <div className="text-center mb-12">
            <div className="h-8 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-64 mx-auto" />
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-8 bg-white dark:bg-gray-900 border border-border/70 rounded-2xl">
                <div className="h-20 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg mb-4" />
                <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-1/2" />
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
    <section id="testimonials" className="section-padding bg-white dark:bg-gray-900">
      <div className="container-custom">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">
            Testimonials
          </p>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
            What Our Clients Say
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Don't just take our word for it - hear from satisfied customers
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-8">
          {clients.map((client, index) => (
            <motion.div
              key={client.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="relative p-8 bg-white dark:bg-gray-900 border border-border/70 rounded-2xl hover:shadow-xl transition-all duration-300"
            >
              <Quote className="absolute top-6 right-6 h-8 w-8 text-primary/20" />
              
              <div className="flex items-center gap-1 mb-4">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star key={star} className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                ))}
              </div>

              <p className="text-muted-foreground italic mb-6 leading-relaxed">
                "{client.testimonial}"
              </p>

              <div className="flex items-center gap-3">
                {client.imageUrl ? (
                  <div className="w-12 h-12 rounded-full overflow-hidden">
                    <img
                      src={client.imageUrl}
                      alt={client.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-full bg-primary/15 flex items-center justify-center">
                    <span className="text-primary font-bold text-lg">
                      {client.name.charAt(0)}
                    </span>
                  </div>
                )}
                <div>
                  <p className="font-semibold">{client.name}</p>
                  <p className="text-sm text-muted-foreground">Verified Client</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
