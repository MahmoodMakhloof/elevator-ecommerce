import type { Metadata } from 'next';
import { inter, cairo, tajawal, playfair } from '@/lib/fonts';
import './globals.css';
import { AppProvider } from '@/components/providers/app-provider';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';

export const metadata: Metadata = {
  metadataBase: new URL('https://montralifts.com'),
  title: 'MontraLifts - Elevator Spare Parts, Maintenance & Services | Egypt',
  description: 'Premium quality elevator spare parts, professional maintenance services, and expert consultation. Trusted supplier for elevators in Egypt. Fast delivery & reliable support.',
  keywords: [
    'elevator spare parts',
    'elevator maintenance',
    'lift services',
    'elevator supplier',
    'building solutions',
    'Egypt elevator',
  ],
  authors: [{ name: 'MontraLifts', url: 'https://montralifts.com' }],
  creator: 'MontraLifts',
  publisher: 'MontraLifts',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://montralifts.com',
    siteName: 'MontraLifts',
    title: 'MontraLifts - Elevator Spare Parts & Services',
    description: 'Premium quality elevator spare parts, professional maintenance services, and expert consultation.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'MontraLifts - Elevator Solutions',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MontraLifts - Elevator Spare Parts & Services',
    description: 'Premium quality elevator spare parts, professional maintenance services, and expert consultation.',
    images: ['/twitter-image.png'],
  },
  alternates: {
    canonical: 'https://montralifts.com',
    languages: {
      'en-US': 'https://montralifts.com',
      'ar-EG': 'https://montralifts.com/ar',
    },
  },
  formatDetection: {
    email: false,
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${cairo.variable} ${tajawal.variable} ${playfair.variable}`}
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
        <link rel="manifest" href="/site.webmanifest" />
        <link rel="canonical" href="https://montralifts.com" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'MontraLifts',
              url: 'https://montralifts.com',
              logo: 'https://montralifts.com/logo.png',
              description: 'Premium elevator spare parts and maintenance services',
              sameAs: [
                'https://www.facebook.com/montralifts',
                'https://www.linkedin.com/company/montralifts',
              ],
              contactPoint: {
                '@type': 'ContactPoint',
                contactType: 'Customer Service',
                telephone: '+20-XXX-XXX-XXXX',
                email: 'info@montralifts.com',
              },
            }),
          }}
        />
      </head>
      <body className={inter.className}>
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
