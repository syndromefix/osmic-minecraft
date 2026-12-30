// Цвета — CSS-переменные (src/styles/themes.css): так три темы (Nebula / Aqua / Monochrome) переключаются без перекомпиляции.
const c = (v) => `rgb(var(${v}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: c('--c-bg'),
        bg2: c('--c-bg2'),
        card: c('--c-card'),
        card2: c('--c-card2'),
        line: c('--c-line'),
        accent: c('--c-accent'),
        accent2: c('--c-accent2'),
        sky: c('--c-sky'),
        orbit: c('--c-orbit'),
        ink: c('--c-ink'),
        mute: c('--c-mute'),
        onaccent: c('--c-on-accent'),
        ok: '#43C98B',
        err: '#EF6464',
      },
      fontFamily: { sans: ['Manrope', 'system-ui', 'sans-serif'] },
      borderRadius: { xl: '0.75rem', '2xl': '1rem', '3xl': '1.5rem' },
      boxShadow: {
        glow: '0 10px 34px -10px rgb(var(--c-accent) / .7)',
        soft: '0 18px 50px -24px rgba(0,0,0,.8)',
      },
    },
  },
  plugins: [],
};
