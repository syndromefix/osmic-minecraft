import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0D0B14',
        bg2: '#151220',
        card: '#1B1728',
        card2: '#211B30',
        line: '#30283F',
        accent: '#8B5CF6',
        accent2: '#6D5AE8',
        sky: '#62B6FF',
        orbit: '#9B87E8',   // цвет сумм ORBIT: приглушённый фиолетовый, близкий к фону
        ink: '#F5F3FA',
        mute: '#A7A1B5',
        ok: '#43C98B',
        err: '#EF6464',
      },
      fontFamily: { sans: ['var(--font-manrope)', 'system-ui', 'sans-serif'] },
      borderRadius: { xl: '0.75rem' },
    },
  },
  plugins: [],
};
export default config;
