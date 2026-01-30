import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: 'hsl(var(--color-primary))',
        'primary-hover': 'hsl(210 100% 55%)',
        
        'darker-bg': 'hsl(220 13% 5%)',
        'dark-accent': 'hsl(250 50% 12%)',
        
        foreground: 'hsl(var(--color-foreground))',
        muted: 'hsl(var(--color-muted))',
        'muted-foreground': 'hsl(var(--color-muted-foreground))',
        border: 'hsl(var(--color-border))',
      },
      fontFamily: {
        sans: ['var(--font-tajawal)', 'sans-serif'],
        arabic: ['var(--font-tajawal)', 'sans-serif'],
        english: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'glow-sm': '0 0 15px rgba(77, 166, 255, 0.2)',
        'glow-md': '0 0 30px rgba(77, 166, 255, 0.3)',
        'glow-lg': '0 0 50px rgba(77, 166, 255, 0.4)',
        'glow-purple': '0 0 30px rgba(139, 92, 246, 0.3)',
      },
      animation: {
        'float': 'float 6s ease-in-out infinite',
        'pulse-slow': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'gradient': 'gradient 8s ease infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-20px)' },
        },
        gradient: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
    },
  },
  plugins: [],
};

export default config;