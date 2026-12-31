/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        green: {
          DEFAULT: '#2ED9A0',
          d: '#20B984',
          deep: '#17A876',
        },
        red: { DEFAULT: '#E8452C' },
        yellow: { DEFAULT: '#F5BE3D', d: '#C8901A' },
        ink: {
          DEFAULT: '#1A1D1F',
          2: '#6B7076',
          3: '#9AA0A6',
        },
        line: '#EDEFF2',
        bg: '#F7F8FA',
        card: '#FFFFFF',
      },
      borderRadius: {
        r: '14px',
      },
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          'PingFang SC',
          'Hiragino Sans GB',
          'Microsoft YaHei',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
}
