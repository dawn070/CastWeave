import { mkdir } from 'node:fs/promises'

import { chromium, expect, test } from '@playwright/test'

const BASE_URL = 'http://localhost:4173'

/**
 * 任务书阶段 5 遗留、阶段 7 要求复核的场景：真实关闭浏览器进程后重新打开。
 * 使用持久化用户目录，IndexedDB 与 localStorage 都保留在磁盘上。
 */
test('关闭浏览器后重新打开仍能恢复项目', async () => {
  const profile = test.info().outputPath('chrome-profile')
  await mkdir(profile, { recursive: true })
  const options = {
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
  }

  const first = await chromium.launchPersistentContext(profile, options)
  try {
    const page = first.pages()[0] ?? (await first.newPage())
    await page.goto(BASE_URL)
    // 首次启动的内置示例就应带完整关系，并明确标注「示例」
    await expect(page.locator('.react-flow__node-person')).toHaveCount(20)
    await expect(page.locator('.react-flow__edge')).toHaveCount(18)
    await expect(page.getByText('示例数据')).toBeVisible()

    await page.getByLabel('选择要导入的 JSON 文件').setInputFiles('docs/projects/youkilledwho.json')
    const dialog = page.getByRole('alertdialog')
    await dialog.getByRole('button', { name: '导入并替换', exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《你杀了谁》')
    await expect(page.locator('.react-flow__node-person')).toHaveCount(20)
    await expect(page.locator('.react-flow__edge')).toHaveCount(18)
  } finally {
    await first.close()
  }

  const second = await chromium.launchPersistentContext(profile, options)
  try {
    const page = second.pages()[0] ?? (await second.newPage())
    await page.goto(BASE_URL)
    await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《你杀了谁》')
    await expect(page.locator('.react-flow__node-person')).toHaveCount(20)
    await expect(page.locator('.react-flow__edge')).toHaveCount(18)
  } finally {
    await second.close()
  }
})
