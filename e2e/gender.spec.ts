import { expect, test, type Page } from '@playwright/test'

import { createProject, openPerson, sidebar } from './helpers'

async function createGenderedPerson(page: Page, name: string, gender?: 'male' | 'female') {
  await sidebar(page).getByRole('button', { name: '新增人物' }).click()
  const input = page.getByLabel('新人物姓名')
  await input.fill(name)
  if (gender) {
    await page
      .getByRole('group', { name: '新人物性别' })
      .getByRole('button', { name: gender === 'male' ? '♂' : '♀', exact: true })
      .click()
  }
  await input.press('Enter')
  await expect(sidebar(page).getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible()
}

/**
 * 性别：可选填写；人物卡片显示 ♂ / ♀；建立关系时排除与性别冲突的预设类型。
 */
test('性别标识与关系过滤', async ({ page }) => {
  await page.goto('/')
  await createProject(page, '性别测试')
  await createGenderedPerson(page, '甲男', 'male')
  await createGenderedPerson(page, '乙女', 'female')
  await createGenderedPerson(page, '丙男', 'male')
  await createGenderedPerson(page, '丁未知')

  await expect(page.locator('.react-flow__node-person')).toHaveCount(4)

  const maleNode = page.locator('.react-flow__node-person').filter({ hasText: '甲男' })
  const femaleNode = page.locator('.react-flow__node-person').filter({ hasText: '乙女' })
  const unknownNode = page.locator('.react-flow__node-person').filter({ hasText: '丁未知' })

  await expect(maleNode).toContainText('♂')
  await expect(maleNode).not.toContainText('♀')
  await expect(femaleNode).toContainText('♀')
  await expect(femaleNode).not.toContainText('♂')
  expect(await unknownNode.innerText()).not.toContain('♂')
  expect(await unknownNode.innerText()).not.toContain('♀')

  // 未填写性别时给出建议
  await openPerson(page, '丁未知')
  await expect(page.getByText('未填写性别 · 建议补充')).toBeVisible()

  // 男 → 女：夫妻可选，母女 / 兄弟不可选
  await openPerson(page, '甲男')
  await page.getByRole('button', { name: '添加', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('终点人物').click()
  await page.getByRole('option', { name: '乙女', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '夫妻', exact: true })).toBeEnabled()
  await expect(dialog.getByRole('button', { name: '订婚', exact: true })).toBeEnabled()
  await expect(dialog.getByRole('button', { name: '母女', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: '姐妹', exact: true })).toBeDisabled()
  await expect(
    dialog.getByText('已根据两端性别排除不可能的关系；任一端未填写性别时不限制。'),
  ).toBeVisible()

  // 男 → 男：夫妻 / 父女 / 兄弟可用性变化
  await dialog.getByLabel('终点人物').click()
  await page.getByRole('option', { name: '丙男', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '夫妻', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: '订婚', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: '父女', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: '父子', exact: true })).toBeEnabled()
  await expect(dialog.getByRole('button', { name: '兄弟', exact: true })).toBeEnabled()

  // 男 → 未知：不对任何关系做性别限制
  await dialog.getByLabel('终点人物').click()
  await page.getByRole('option', { name: '丁未知', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '夫妻', exact: true })).toBeEnabled()
  await expect(dialog.getByRole('button', { name: '母女', exact: true })).toBeEnabled()

  await dialog.getByRole('button', { name: '取消', exact: true }).click()
})
