import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // 腾讯股票行情：开发时由 dev server 转发，绕开浏览器跨域限制
      '/qt': {
        target: 'https://qt.gtimg.cn',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/qt/, ''),
        headers: { Referer: 'https://gu.qq.com/' },
      },
    },
  },
})
