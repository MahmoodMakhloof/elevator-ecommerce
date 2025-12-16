'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store/auth.store';
import {
  LogOut,
  LayoutDashboard,
  Palette,
  Lightbulb,
  Building2,
  BookOpen,
  Users,
  Wrench,
  Settings,
  Zap
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const cmsNavigation = [
  { name: 'Back to Dashboard', href: '/dashboard', icon: LayoutDashboard, key: 'back' },
  { name: 'Services', href: '/cms/services', icon: Wrench, key: 'services' },
  { name: 'Lift Types', href: '/cms/lift-types', icon: Lightbulb, key: 'lift-types' },
  { name: 'Portfolio', href: '/cms/portfolio', icon: Building2, key: 'portfolio' },
  { name: 'Blog Posts', href: '/cms/blog', icon: BookOpen, key: 'blog' },
  { name: 'Clients', href: '/cms/clients', icon: Users, key: 'clients' },
  { name: 'Hero', href: '/cms/hero', icon: Zap, key: 'hero' },
  { name: 'Settings', href: '/cms/settings', icon: Settings, key: 'settings' },
];

export default function CMSLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isAdmin, logout, user } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated || !isAdmin()) {
      router.push('/login');
    }
  }, [isAuthenticated, isAdmin, router]);

  if (!isAuthenticated || !isAdmin()) {
    return null;
  }

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="hidden w-64 border-r bg-muted/40 md:block">
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center border-b px-6">
            <div className="flex items-center gap-2">
              <Palette className="h-6 w-6 text-primary" />
              <h2 className="text-lg font-semibold">CMS</h2>
            </div>
          </div>
          <nav className="flex-1 space-y-1 p-4">
            {cmsNavigation.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.name}
                </Link>
              );
            })}
          </nav>
          <div className="border-t p-4">
            <div className="mb-2 px-3 py-2 text-sm text-muted-foreground">
              {user?.name || 'Admin'}
            </div>
            <Button
              variant="ghost"
              className="w-full justify-start"
              onClick={handleLogout}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        <div className="container mx-auto p-4 md:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
