import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Inter, Tajawal } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/app-provider";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Toaster } from "sonner";
import { ChatWidget } from "@/components/chat/ChatWidget";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const tajawal = Tajawal({
  subsets: ["arabic", "latin"],
  variable: "--font-tajawal",
  weight: ["400", "500", "700"]
});

async function getServerLocale(): Promise<"ar" | "en"> {
  const cookieStore = await cookies();
  return cookieStore.get("preferred-locale")?.value === "en" ? "en" : "ar";
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  if (locale === "en") {
    return {
      title: "Montra Marketplace — Elevator parts, cabins & projects",
      description:
        "Upload your bill of materials and receive competitive quotes from verified suppliers. The smart way to source elevator parts, cabins and projects in Egypt.",
    };
  }
  return {
    title: "مونترا ماركت بليس — قطع غيار المصاعد والكبائن والمشاريع",
    description:
      "ارفع قائمة المواد الخاصة بك واحصل على عروض أسعار تنافسية من موردين معتمدين. الطريقة الذكية لتوريد قطع غيار المصاعد والكبائن والمشاريع في مصر.",
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getServerLocale();

  return (
    <html
      lang={locale}
      dir={locale === "en" ? "ltr" : "rtl"}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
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
            <main className="flex-1 overflow-x-clip">
              {children}
            </main>
            <Footer />
          </div>
          <Toaster position="top-right" richColors />
          <ChatWidget />
        </AppProvider>
      </body>
    </html>
  );
}
