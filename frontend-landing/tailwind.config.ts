import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: '#1a5f7a',
        secondary: '#ff8c00',
        accent: '#00a8cc',
      },
    },
  },
  plugins: [],
};

export default config;
