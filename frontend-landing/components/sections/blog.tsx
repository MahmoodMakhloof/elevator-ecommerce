'use client';

import { useEffect, useState } from 'react';
import { getBlogPosts } from '@/lib/api';
import { motion } from 'framer-motion';
import { Calendar, ArrowRight } from 'lucide-react';

interface BlogPost {
  id: string;
  title: string;
  excerpt: string;
  slug: string;
  published_at?: string;
}

export function BlogSection() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPosts = async () => {
      try {
        const data = await getBlogPosts();
        setPosts(Array.isArray(data) ? data.slice(0, 3) : []);
      } catch (error) {
        console.error('Failed to fetch blog posts:', error);
        setPosts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchPosts();
  }, []);

  if (loading) {
    return (
      <section className="section-padding bg-gradient-to-b from-white to-blue-50/30 dark:from-gray-900 dark:to-blue-950/10">
        <div className="container-custom">
          <div className="text-center mb-12">
            <div className="h-8 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-48 mx-auto mb-4" />
            <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-80 mx-auto" />
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-6 bg-white dark:bg-gray-900 border border-border/70 rounded-2xl">
                <div className="h-6 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-full mb-3" />
                <div className="h-4 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-full mb-2" />
                <div className="h-4 bg-gray-200 dark:bg-gray-800 animate-pulse rounded-lg w-3/4" />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!posts.length) {
    return null;
  }

  return (
    <section className="section-padding bg-gradient-to-b from-white to-blue-50/30 dark:from-gray-900 dark:to-blue-950/10">
      <div className="container-custom">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">
            Resources
          </p>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
            Latest News & Insights
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Stay updated with industry trends and best practices
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-8">
          {posts.map((post, index) => (
            <motion.article
              key={post.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group p-6 bg-white dark:bg-gray-900 border border-border/70 rounded-2xl hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
            >
              {post.published_at && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
                  <Calendar className="h-4 w-4" />
                  <time>{new Date(post.published_at).toLocaleDateString()}</time>
                </div>
              )}
              <h3 className="text-xl font-bold mb-3 group-hover:text-primary transition-colors line-clamp-2">
                {post.title}
              </h3>
              <p className="text-muted-foreground mb-4 line-clamp-3 leading-relaxed">
                {post.excerpt}
              </p>
              <a
                href={`/blog/${post.slug}`}
                className="inline-flex items-center gap-2 text-primary hover:text-primary/80 font-semibold group"
              >
                Read More
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </a>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
