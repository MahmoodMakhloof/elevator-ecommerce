import type { Metadata } from "next";
import { Inter, Tajawal } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/app-provider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Toaster } from "sonner";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const tajawal = Tajawal({ 
  subsets: ["arabic", "latin"], 
  variable: "--font-tajawal",
  weight: ["400", "500", "700"]
});

export const metadata: Metadata = {
  title: "Montra Marketplace - منصة ذكية لتوريد قطع غيار المصاعد",
  description: "ارفع قائمة المواد الخاصة بك واحصل على عروض أسعار تنافسية من موردين معتمدين. الطريقة الذكية لتوريد قطع غيار المصاعد في مصر.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var raw=localStorage.getItem('montra-theme');if(!raw)return;var dark=raw==='dark';try{var p=JSON.parse(raw);dark=!!(p&&p.state&&p.state.theme==='dark');}catch(e){}if(dark)document.documentElement.classList.add('dark');}catch(e){}})();",
          }}
        />
      </head>
      <body className={`${tajawal.variable} ${inter.variable} ${tajawal.className}`}>
        <AppProvider>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="flex-1">
              {children}
            </main>
            <Footer />
          </div>
          <Toaster position="top-right" richColors />
        </AppProvider>
      </body>
    </html>
  );
}
