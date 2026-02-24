/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          primary: '#0A0A0A',
          card: '#1A1A1A',
          'card-hover': '#252525',
        },
        accent: {
          DEFAULT: '#00D4AA',
          hover: '#00E8BB',
        },
      },
    },
  },
  plugins: [],
};
