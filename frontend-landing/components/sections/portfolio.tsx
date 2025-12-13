'use client';

import { useEffect, useState } from 'react';
import { getPortfolio } from '@/lib/api';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ExternalLink } from 'lucide-react';

interface Project {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  completed_at?: string;
}

export function PortfolioSection() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const data = await getPortfolio();
        if (Array.isArray(data) && data.length > 0) {
          setProjects(data.slice(0, 6));
        } else {
          setProjects([
            { id: '1', title: 'City Mall Tower', description: 'Complete elevator modernization for a 20-story commercial building in downtown Cairo.' },
            { id: '2', title: 'Residential Complex', description: 'Installation of 8 passenger elevators in a luxury residential project with smart features.' },
            { id: '3', title: 'Hotel Grand Palace', description: 'High-speed elevator installation and maintenance contract for 5-star hotel.' },
            { id: '4', title: 'Industrial Warehouse', description: 'Freight elevator installation for logistics facility with heavy load capacity.' },
            { id: '5', title: 'Medical Center', description: 'Hospital elevator upgrade with backup power systems and emergency protocols.' },
            { id: '6', title: 'Shopping Complex', description: 'Escalator and elevator installation for major retail center.' },
          ]);
        }
      } catch (error) {
        console.error('Failed to fetch portfolio:', error);
        setProjects([
          { id: '1', title: 'City Mall Tower', description: 'Complete elevator modernization for a 20-story commercial building in downtown Cairo.' },
          { id: '2', title: 'Residential Complex', description: 'Installation of 8 passenger elevators in a luxury residential project with smart features.' },
          { id: '3', title: 'Hotel Grand Palace', description: 'High-speed elevator installation and maintenance contract for 5-star hotel.' },
          { id: '4', title: 'Industrial Warehouse', description: 'Freight elevator installation for logistics facility with heavy load capacity.' },
          { id: '5', title: 'Medical Center', description: 'Hospital elevator upgrade with backup power systems and emergency protocols.' },
          { id: '6', title: 'Shopping Complex', description: 'Escalator and elevator installation for major retail center.' },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchProjects();
  }, []);

  if (loading) {
    return (
      <section className="section-padding bg-gradient-to-b from-blue-50/30 to-white dark:from-blue-950/10 dark:to-gray-900">
        <div className="container-custom">
          <div className="text-center mb-12">
            <div className="h-8 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-48 mx-auto mb-4" />
            <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-80 mx-auto" />
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="rounded-2xl overflow-hidden border border-border/70">
                <div className="h-56 bg-gray-200 dark:bg-gray-800 animate-pulse" />
                <div className="p-6">
                  <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-3/4 mb-3" />
                  <div className="h-4 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!projects.length) {
    return null;
  }

  return (
    <section id="portfolio" className="section-padding bg-gradient-to-b from-blue-50/30 to-white dark:from-blue-950/10 dark:to-gray-900">
      <div className="container-custom">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">
            Success Stories
          </p>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
            Our Portfolio
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Explore our successful elevator projects and installations
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {projects.map((project, index) => (
            <motion.div
              key={project.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group rounded-2xl overflow-hidden border border-border/70 bg-white dark:bg-gray-900 hover:shadow-2xl transition-all duration-300 hover:-translate-y-1"
            >
              {project.imageUrl ? (
                <div className="relative h-56 w-full bg-gradient-to-br from-primary/10 to-blue-500/10 overflow-hidden">
                  <Image
                    src={project.imageUrl}
                    alt={project.title}
                    fill
                    className="object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-end p-4">
                    <ExternalLink className="h-6 w-6 text-white" />
                  </div>
                </div>
              ) : (
                <div className="relative h-56 w-full bg-gradient-to-br from-primary/10 to-blue-500/10 flex items-center justify-center">
                  <ExternalLink className="h-12 w-12 text-primary/30" />
                </div>
              )}
              <div className="p-6">
                <h3 className="text-xl font-bold mb-2 group-hover:text-primary transition-colors">
                  {project.title}
                </h3>
                <p className="text-muted-foreground text-sm leading-relaxed line-clamp-2">
                  {project.description}
                </p>
                {project.completed_at && (
                  <p className="text-xs text-muted-foreground mt-3">
                    Completed: {new Date(project.completed_at).toLocaleDateString()}
                  </p>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
