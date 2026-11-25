import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#08060F',
        bg2: '#0F0B1A',
        card: '#141020',
        card2: '#1C1631',
        line: '#2A2142',
        accent: '#8B5CF6',
        accent2: '#7448EA',
        sky: '#62B6FF',
        orbit: '#9B87E8',   // цвет сумм ORBIT: приглушённый фиолетовый, близкий к фону
        ink: '#F5F3FA',
        mute: '#A7A1B5',
        ok: '#43C98B',
        err: '#EF6464',
      },
      fontFamily: { sans: ['var(--font-manrope)', 'system-ui', 'sans-serif'] },
      borderRadius: { xl: '0.875rem', '2xl': '1.25rem', '3xl': '1.75rem' },
      boxShadow: {
        glow: '0 10px 34px -10px rgba(139,92,246,.7)',
        soft: '0 18px 50px -24px rgba(0,0,0,.8)',
      },
    },
  },
  plugins: [],
};
export default config;
