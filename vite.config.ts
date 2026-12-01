import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // 相对路径：dist/ 可以直接部署在域名根目录或任意子路径，无需改构建参数
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // 把长期不变的依赖拆成独立 chunk：首屏并行下载，回访直接命中缓存
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            { name: 'xyflow', test: /node_modules[\\/]@xyflow[\\/]/, priority: 15 },
            // elkjs 必须保持动态 chunk，不能并入静态依赖，否则首屏会多下载 1.4 MB
            { name: 'data', test: /node_modules[\\/]dexie[\\/]/, priority: 10 },
            {
              name: 'ui',
              test: /node_modules[\\/](radix-ui|@radix-ui|sonner|lucide-react|class-variance-authority|clsx|tailwind-merge)[\\/]/,
              priority: 5,
            },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    clearMocks: true,
    // E2E 由 Playwright 单独运行；Vitest 只跑 src 下的单元 / 组件测试
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**', 'spike/**'],
  },
})
