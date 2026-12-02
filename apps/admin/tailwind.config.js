/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#F58220',
          light: '#FFB84D',
          dark: '#DE6F12',
          soft: '#FEF3E7',
        },
        ink: {
          DEFAULT: '#0E141B',
          light: '#182230',
        },
        surface: '#F7F7F8',
        line: '#EAEAEC',
        cream: '#FDF8F1',
        'cream-line': '#F3E3C9',
        dark: '#0E141B',
        gray: {
          50: '#F9F9F9',
          100: '#F3F3F3',
          200: '#E8E8E8',
          300: '#D3D3D3',
          400: '#A6A6A6',
          500: '#808080',
          600: '#595959',
          700: '#404040',
          800: '#292929',
          900: '#1A1A1A',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.75rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(16, 24, 40, 0.05)',
        pop: '0 12px 32px -12px rgba(16, 24, 40, 0.18)',
      },
    },
  },
  plugins: [],
}
