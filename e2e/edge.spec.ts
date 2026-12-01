import { chromium, expect, test } from '@playwright/test'

const BASE_URL = 'http://localhost:4173'

/**
 * 跨浏览器冒烟：本机同时装有 Microsoft Edge（Chromium）。
 * Firefox / Safari 在 Windows 上不可得，报告中如实标注未验证。
 */
test('Microsoft Edge：加载画布并可新建项目', async () => {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto(BASE_URL)
    await expect(page.locator('.react-flow__node-person')).toHaveCount(20)
    await expect(page.locator('.react-flow__edge')).toHaveCount(0)

    await page.getByRole('button', { name: '项目菜单' }).click()
    await page.getByRole('button', { name: '新建项目' }).click()
    const input = page.getByLabel('项目名称')
    await input.fill('Edge 冒烟项目')
    await input.press('Enter')
    await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《Edge 冒烟项目》')
    await expect(page.getByText('还没有人物')).toBeVisible()

    expect(errors).toEqual([])
  } finally {
    await browser.close()
  }
})
