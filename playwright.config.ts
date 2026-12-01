import { defineConfig } from '@playwright/test'

/**
 * 端到端测试：使用本机安装的 Chrome（channel=chrome），不下载 Playwright 浏览器。
 * 因此运行前需要本机已有 Google Chrome；没有时在 `npm run test:e2e` 前安装即可。
 *
 * webServer 会先构建再启动生产预览，验证的是真实产物而不是 dev server。
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    // 不复用已有服务：E2E 必须验证最新构建，避免旧 dist 造成假通过
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
