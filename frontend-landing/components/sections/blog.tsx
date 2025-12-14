'use client';

import { useEffect, useState } from 'react';
import { getBlogPosts } from '@/lib/api';
import { motion } from 'framer-motion';

interface BlogPost {
  id: string;
  title: string;
  excerpt: string;
  slug: string;
  featuredImage?: string;
  category?: string;
  published_at?: string;
}

export function BlogSection() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPosts = async () => {
      try {
        const data = await getBlogPosts();
        setPosts(Array.isArray(data) ? data.slice(0, 6) : []);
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
      <section id="blog" className="section-padding bg-gradient-to-b from-background to-background">
        <div className="container-custom">
          <div className="flex items-end justify-between mb-8">
            <div>
              <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">Insights</p>
              <h2 className="text-3xl md:text-4xl font-bold">Latest Blog Posts</h2>
            </div>
            <a href="#" className="text-primary hover:text-primary/80 font-semibold">View All</a>
          </div>

          <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="flex-shrink-0 w-[85%] sm:w-[60%] lg:w-[33%] p-4 rounded-2xl border border-border bg-card">
                <div className="h-48 bg-accent/20 rounded-xl animate-pulse" />
                <div className="h-5 bg-accent/20 rounded-lg mt-4 w-3/4 animate-pulse" />
                <div className="h-4 bg-accent/20 rounded-lg mt-2 w-1/3 animate-pulse" />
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
    <section id="blog" className="section-padding bg-gradient-to-b from-background to-background">
      <div className="container-custom">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-primary font-semibold mb-2">Insights</p>
            <h2 className="text-3xl md:text-4xl font-bold">Latest Blog Posts</h2>
          </div>
          <a href="#" className="text-primary hover:text-primary/80 font-semibold">View All</a>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="relative"
        >
          <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {posts.map((post, idx) => (
              <motion.div
                key={post.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: idx * 0.05 }}
                className="group relative flex-shrink-0 w-[85%] sm:w-[60%] lg:w-[33%] snap-start rounded-2xl overflow-hidden border border-border bg-card hover:border-primary/40 hover:shadow-xl transition-all"
              >
                <div className="relative h-48 w-full overflow-hidden bg-primary/5">
                  {post.featuredImage ? (
                    <img src={post.featuredImage} alt={post.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">No image</div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent" />
                </div>
                <div className="p-4">
                  <div className="text-xs text-muted-foreground">{post.category || 'Updates'}</div>
                  <h3 className="mt-2 font-semibold line-clamp-2 text-foreground">{post.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{post.excerpt}</p>
                  <a href="#" className="mt-4 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-semibold transition-colors">Read More</a>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
