import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/app-provider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";

const font = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ElevateX Client",
  description: "Modern marketplace for elevator parts, suppliers, and trades."
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={font.className}>
        <AppProvider>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="container flex-1 py-10">{children}</main>
            <Footer />
          </div>
        </AppProvider>
      </body>
    </html>
  );
}

