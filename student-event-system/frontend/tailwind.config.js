/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "'Be Vietnam Pro'",
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          "'Segoe UI'",
          'sans-serif',
        ],
      },
      colors: {
        brand: {
          50: '#FFF5EE',
          100: '#FDECE0',
          200: '#FAD4B8',
          300: '#FFB07A',
          400: '#FF944D',
          500: '#F36F21',
          600: '#E05A10',
          700: '#B84308',
          800: '#93360C',
          900: '#782E0E',
          950: '#431407',
        },
        dnu: {
          orange: '#F36F21',
          orangeHover: '#E05A10',
          orangeDark: '#DC5912',
          orangeDeep: '#B84308',
          espresso: '#181512',
          ivory: '#FAF7F4',
          surface: '#FFFFFF',
          border: '#EFEAE4',
          darkCanvas: '#11100E',
          darkPanel: '#161412',
          darkCard: '#1B1917',
          darkCardHover: '#221F1C',
          darkBorder: '#2B2623',
        },
      },
      boxShadow: {
        card: 'var(--shadow-card)',
      },
    },
  },
  plugins: [],
};
