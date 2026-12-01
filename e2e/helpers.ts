import { expect, type Page } from '@playwright/test'

/** 左栏（项目导航）；人物 / 群体行都在这里点击 */
export function sidebar(page: Page) {
  return page.getByRole('complementary', { name: '项目导航' })
}

export async function openProjectMenu(page: Page) {
  const list = page.getByRole('list', { name: '项目列表' })
  if (await list.isVisible()) return
  await page.getByRole('button', { name: '项目菜单' }).click()
  await expect(list).toBeVisible()
}

export async function createProject(page: Page, name: string) {
  await openProjectMenu(page)
  await page.getByRole('button', { name: '新建项目' }).click()
  const input = page.getByLabel('项目名称')
  await input.fill(name)
  await input.press('Enter')
  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText(`《${name}》`)
}

export async function createGroup(page: Page, name: string) {
  await sidebar(page).getByRole('button', { name: '新增群体' }).click()
  const input = page.getByLabel('新群体名称')
  await input.fill(name)
  await input.press('Enter')
  await expect(sidebar(page).getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible()
}

export async function createPerson(page: Page, name: string) {
  await sidebar(page).getByRole('button', { name: '新增人物' }).click()
  const input = page.getByLabel('新人物姓名')
  await input.fill(name)
  await input.press('Enter')
  await expect(sidebar(page).getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible()
}

export async function openPerson(page: Page, name: string) {
  await sidebar(page)
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
}

export async function assignGroup(page: Page, personName: string, groupName: string) {
  await openPerson(page, personName)
  await page.getByRole('button', { name: '编辑', exact: true }).click()
  const form = page.getByRole('form', { name: '编辑人物' })
  await form.getByRole('checkbox', { name: groupName }).check()
  await form.getByRole('button', { name: '保存', exact: true }).click()
  await expect(form).toBeHidden()
}

export async function createRelation(
  page: Page,
  personName: string,
  targetName: string,
  type: string,
) {
  await openPerson(page, personName)
  await page.getByRole('button', { name: '添加', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('终点人物').click()
  await page.getByRole('option', { name: targetName, exact: true }).click()
  await dialog.getByRole('button', { name: type, exact: true }).click()
  await dialog.getByRole('button', { name: '创建关系', exact: true }).click()
  await expect(dialog).toBeHidden()
}

export async function importProjectFile(page: Page, filePath: string) {
  await page.getByLabel('选择要导入的 JSON 文件').setInputFiles(filePath)
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '导入并替换', exact: true }).click()
  await expect(dialog).toBeHidden()
}

/** 取 React Flow 节点内联 transform 里的平移量，用于比较布局坐标 */
export function translateOf(style: string | null): string | null {
  return style?.match(/translate\(([^)]+)\)/)?.[1] ?? null
}
