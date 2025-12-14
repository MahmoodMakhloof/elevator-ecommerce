'use client';

import { useEffect, useState } from 'react';
import { getServices } from '@/lib/api';
import { motion } from 'framer-motion';
import { 
  Wrench, 
  Package, 
  HeadphonesIcon, 
  Shield, 
  Truck,
  ClipboardCheck 
} from 'lucide-react';

interface Service {
  id: string;
  title: string;
  description: string;
  icon?: string;
  image?: string;
}

const defaultIcons = [Wrench, Package, HeadphonesIcon, Shield, Truck, ClipboardCheck];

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
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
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
          // Fallback data
          setServices([
            { id: '1', title: 'Spare Parts Supply', description: 'Premium quality elevator spare parts from leading manufacturers with fast delivery and competitive pricing.' },
            { id: '2', title: 'Maintenance Services', description: 'Preventive and corrective maintenance to keep your elevators running smoothly and safely 24/7.' },
            { id: '3', title: 'Technical Consultation', description: 'Expert advice on elevator systems, upgrades, and modernization projects from certified professionals.' },
            { id: '4', title: 'Emergency Support', description: '24/7 emergency support and rapid response for critical elevator issues and breakdowns.' },
            { id: '5', title: 'Installation Services', description: 'Professional installation of elevator systems and components by certified technicians.' },
            { id: '6', title: 'Modernization', description: 'Upgrade aging elevator systems with modern technology and improved energy efficiency.' },
          ]);
        }
      } catch (error) {
        console.error('Failed to fetch services:', error);
        // Fallback data on error
        setServices([
          { id: '1', title: 'Spare Parts Supply', description: 'Premium quality elevator spare parts from leading manufacturers with fast delivery and competitive pricing.' },
          { id: '2', title: 'Maintenance Services', description: 'Preventive and corrective maintenance to keep your elevators running smoothly and safely 24/7.' },
          { id: '3', title: 'Technical Consultation', description: 'Expert advice on elevator systems, upgrades, and modernization projects from certified professionals.' },
          { id: '4', title: 'Emergency Support', description: '24/7 emergency support and rapid response for critical elevator issues and breakdowns.' },
          { id: '5', title: 'Installation Services', description: 'Professional installation of elevator systems and components by certified technicians.' },
          { id: '6', title: 'Modernization', description: 'Upgrade aging elevator systems with modern technology and improved energy efficiency.' },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchServices();
  }, []);

  if (loading) {
    return (
      <section className="section-padding bg-gradient-to-b from-[#0a0a0a] to-blue-950/20">
        <div className="container-custom">
          <div className="text-center mb-16">
            <div className="h-8 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-48 mx-auto mb-4" />
            <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-96 mx-auto" />
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="p-8 bg-card border border-border/70 rounded-2xl shadow-lg">
                <div className="h-12 w-12 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-xl mb-4" />
                <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-3/4 mb-3" />
                <div className="h-4 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-full mb-2" />
                <div className="h-4 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-5/6" />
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
    <section id="services" className="section-padding bg-gradient-to-b from-[#0a0a0a] to-blue-950/20">
      <div className="container-custom">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">
            What We Offer
          </p>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
            Professional Elevator Solutions
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Comprehensive services to keep your elevators running smoothly and safely
          </p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="grid md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {services.map((service, index) => {
            const IconComponent = defaultIcons[index % defaultIcons.length];
            return (
              <motion.div
                key={service.id}
                variants={itemVariants}
                className="group relative p-8 bg-card border border-border/70 rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1 overflow-hidden"
              >
                {/* Background gradient on hover */}
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                
                {/* Service Image or Icon */}
                {service.image ? (
                  <div className="relative z-10 mb-5">
                    <div className="w-full h-48 rounded-xl overflow-hidden">
                      <img
                        src={service.image}
                        alt={service.title}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="relative z-10">
                    <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-5 group-hover:bg-primary/15 transition-colors">
                      <IconComponent className="h-7 w-7 text-primary" />
                    </div>
                  </div>
                )}
                
                <div className="relative z-10">
                  <h3 className="text-xl font-bold mb-3 group-hover:text-primary transition-colors">
                    {service.title}
                  </h3>
                  
                  <p className="text-muted-foreground leading-relaxed">
                    {service.description}
                  </p>
                </div>

                {/* Decorative element */}
                <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors" />
              </motion.div>
            );
          })}
        </motion.div>

        {/* CTA at bottom of services */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="text-center mt-16"
        >
          <a
            href="/marketplace"
            className="inline-flex items-center gap-2 px-8 py-4 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-all duration-200 font-semibold shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30"
          >
            Explore Our Services
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 8l4 4m0 0l-4 4m4-4H3"
              />
            </svg>
          </a>
        </motion.div>
      </div>
    </section>
  );
}
