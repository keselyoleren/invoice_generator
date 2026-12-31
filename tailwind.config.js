import defaultTheme from 'tailwindcss/defaultTheme';

/** A color scale read from the CSS variables in src/index.css (design tokens). */
const scale = (name, steps) =>
  Object.fromEntries(steps.map(step => [step, `rgb(var(--${name}-${step}) / <alpha-value>)`]));

const FULL = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    screens: {
      xs: '420px',
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        // `primary` alone is the brand color (700), e.g. bg-primary.
        primary: { DEFAULT: 'rgb(var(--primary-700) / <alpha-value>)', ...scale('primary', FULL) },
        success: scale('success', FULL),
        warning: scale('warning', FULL),
        danger: scale('danger', FULL),
        info: scale('info', FULL),
        neutral: scale('neutral', FULL),
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', ...defaultTheme.fontFamily.sans],
        // Headlines of the landing page only; loaded there.
        display: ['"Archivo Variable"', ...defaultTheme.fontFamily.sans],
        // The receipt in the landing hero.
        receipt: ['"IBM Plex Mono"', ...defaultTheme.fontFamily.mono],
      },
    },
  },
  plugins: [],
};
