'use client';

import { useEffect, useState } from 'react';
import { getLiftTypes } from '@/lib/api';
import { motion } from 'framer-motion';
import { CheckCircle } from 'lucide-react';

interface LiftType {
  id: string;
  name: string;
  description: string;
}

export function LiftTypesSection() {
  const [liftTypes, setLiftTypes] = useState<LiftType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLiftTypes = async () => {
      try {
        const data = await getLiftTypes();
        setLiftTypes(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error('Failed to fetch lift types:', error);
        setLiftTypes([]);
      } finally {
        setLoading(false);
      }
    };

    fetchLiftTypes();
  }, []);

  if (loading) {
    return (
      <section className="section-padding bg-white dark:bg-gray-900">
        <div className="container-custom">
          <div className="text-center mb-12">
            <div className="h-8 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-64 mx-auto mb-4" />
            <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-96 mx-auto" />
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-6 border border-border/70 rounded-xl">
                <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-3/4 mb-3" />
                <div className="h-4 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-full" />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!liftTypes.length) {
    return null;
  }

  return (
    <section className="section-padding bg-white dark:bg-gray-900">
      <div className="container-custom">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">
            Our Expertise
          </p>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
            Lift Types We Serve
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Complete solutions for all elevator types
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {liftTypes.map((liftType, index) => (
            <motion.div
              key={liftType.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group p-6 border-2 border-border/70 rounded-xl hover:border-primary/50 hover:shadow-lg transition-all duration-200 bg-white dark:bg-gray-900"
            >
              <div className="flex items-start gap-3 mb-3">
                <CheckCircle className="h-6 w-6 text-primary flex-shrink-0 mt-0.5" />
                <h3 className="text-lg font-bold group-hover:text-primary transition-colors">
                  {liftType.name}
                </h3>
              </div>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {liftType.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
