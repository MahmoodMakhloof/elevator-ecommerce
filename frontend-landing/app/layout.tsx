import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/components/providers/app-provider';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';

const font = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'MontraLifts - Elevator Spare Parts & Services',
  description: 'Professional elevator solutions for modern buildings. Premium spare parts, expert maintenance, and trusted partnerships.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={font.className}>
        <AppProvider>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="flex-1">
              {children}
            </main>
            <Footer />
          </div>
        </AppProvider>
      </body>
    </html>
  );
}
