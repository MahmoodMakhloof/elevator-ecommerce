import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // WordPress/Astra color palette matching
        primary: '#0085FF',
        'primary-hover': '#0177E3',
        secondary: '#FFFFFF',
        'light-bg': '#E7F6FF',
        'dark-bg': '#212A37',
        'darker-bg': '#0F172A',
        'darkest-bg': '#070614',
        gray: '#4F5B62',
        'near-black': '#222222',
      },
      fontFamily: {
        sans: ['var(--font-tajawal)', 'sans-serif'],
        arabic: ['var(--font-tajawal)', 'sans-serif'],
        english: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
