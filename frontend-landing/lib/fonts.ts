import { Inter, Tajawal } from "next/font/google";

/**
 * Tajawal font - matches WordPress landing (Arabic support)
 * Primary font for all text including Arabic content
 */
export const tajawal = Tajawal({
  subsets: ["arabic", "latin"],
  display: "swap",
  variable: "--font-tajawal",
  weight: ["400", "700"],
});

/**
 * Inter font - English fallback
 */
export const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
  weight: ["400", "500", "600", "700"],
});

/**
 * Font classes object for easy usage
 */
export const fontClasses = {
  sans: tajawal.className,
  body: tajawal.className,
  heading: tajawal.className,
};

/**
 * Font variables for use in CSS
 */
export const fontVariables = `${tajawal.variable} ${inter.variable}`;
