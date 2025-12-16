import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // 🚀 يتم سحب القيمة من CSS Variables لضمان التناسق
        primary: 'hsl(var(--color-primary))', // #55AFFF
        'primary-hover': 'hsl(210 90% 50%)', // أغمق قليلاً للتحويم
        
        // 🚀 ألوان الخلفية الداكنة
        'darker-bg': 'hsl(220 10% 3%)', // #09090b - Base Background
        'dark-accent': 'hsl(222 47% 7%)', // Dark Accent Background (Secondary)
        
        // 🚀 ألوان الواجهة
        foreground: 'hsl(var(--color-foreground))', // White text
        muted: 'hsl(var(--color-muted))',
        'muted-foreground': 'hsl(var(--color-muted-foreground))', // Light Gray text
        border: 'hsl(var(--color-border))',
      },
      fontFamily: {
        // 🚀 توحيد الخطوط باستخدام خط عربي حديث (مثل Tajawal)
        sans: ['var(--font-tajawal)', 'sans-serif'],
        arabic: ['var(--font-tajawal)', 'sans-serif'],
        english: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      // 🚀 إضافة ظلال قوية متوهجة (Optional: If you want pre-defined glow shadows)
      boxShadow: {
        'glow-sm': '0 0px 8px rgba(var(--color-primary), 0.2)',
        'glow-md': '0 0px 15px rgba(var(--color-primary), 0.3)',
      }
    },
  },
  plugins: [],
};

export default config;