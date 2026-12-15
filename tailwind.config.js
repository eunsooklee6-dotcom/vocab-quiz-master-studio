/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Pretendard Variable',
          'Pretendard',
          '-apple-system',
          'BlinkMacSystemFont',
          'Apple SD Gothic Neo',
          'Noto Sans KR',
          'Segoe UI',
          'sans-serif',
        ],
        display: [
          'Pretendard Variable',
          'Pretendard',
          'Noto Sans KR',
          'sans-serif',
        ],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 28px rgba(56, 189, 248, 0.25)',
        'glow-emerald': '0 0 28px rgba(16, 185, 129, 0.25)',
        'glow-amber': '0 0 28px rgba(251, 191, 36, 0.25)',
      },
    },
  },
  plugins: [],
};
