import { readFile, writeFile } from 'node:fs/promises'

import { expect, test } from '@playwright/test'

import {
  assignGroup,
  createGroup,
  createPerson,
  createProject,
  createRelation,
  importProjectFile,
  sidebar,
  translateOf,
} from './helpers'

const GROUPS = ['樱木家', '栗原家', '山之内家', '高塚家', '小坂家']
const PERSONS: Array<{ name: string; group: string }> = [
  { name: '千鹤', group: '樱木家' },
  { name: '洋一', group: '樱木家' },
  { name: '理惠', group: '栗原家' },
  { name: '由美子', group: '高塚家' },
  { name: '正则', group: '小坂家' },
  { name: '静枝', group: '山之内家' },
]
const RELATIONS: Array<{ source: string; target: string; type: string }> = [
  { source: '千鹤', target: '洋一', type: '夫妻' },
  { source: '千鹤', target: '理惠', type: '母女' },
  { source: '理惠', target: '正则', type: '订婚' },
  { source: '洋一', target: '由美子', type: '同事' },
  { source: '由美子', target: '千鹤', type: '上下级' },
]

/**
 * 任务书阶段 7 最终验收场景：
 * 新建项目 → 5 群体 → 人物与归属 → 关系 → 布局 → 拖动 → 刷新恢复 →
 * 导出 JSON / SVG / PNG → 用 JSON 恢复项目。
 */
test('最终验收：从新建项目到导出与恢复', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《你杀了谁》')

  await createProject(page, 'E2E 验收小说')
  await expect(page.getByText('还没有人物')).toBeVisible()

  for (const group of GROUPS) await createGroup(page, group)
  for (const person of PERSONS) await createPerson(page, person.name)
  for (const person of PERSONS) await assignGroup(page, person.name, person.group)
  for (const relation of RELATIONS) {
    await createRelation(page, relation.source, relation.target, relation.type)
  }

  await expect(page.locator('.react-flow__node-person')).toHaveCount(PERSONS.length)
  await expect(page.locator('.react-flow__edge')).toHaveCount(RELATIONS.length)
  await expect(page.locator('.react-flow__node-groupRegion')).toHaveCount(GROUPS.length)

  // 拖动千鹤，松手后坐标应被记住
  const node = page.locator('.react-flow__node-person').filter({ hasText: '千鹤' })
  const beforeDrag = translateOf(await node.getAttribute('style'))
  const box = await node.boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
  await page.mouse.down()
  await page.mouse.move(box!.x + box!.width / 2 + 70, box!.y + box!.height / 2 + 40, {
    steps: 10,
  })
  await page.mouse.up()
  await expect.poll(async () => translateOf(await node.getAttribute('style'))).not.toBe(beforeDrag)
  const afterDrag = translateOf(await node.getAttribute('style'))

  // 刷新后人员、关系、群体与拖动坐标都恢复
  await page.reload()
  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《E2E 验收小说》')
  await expect(page.locator('.react-flow__node-person')).toHaveCount(PERSONS.length)
  await expect(page.locator('.react-flow__edge')).toHaveCount(RELATIONS.length)
  const afterReload = translateOf(
    await page
      .locator('.react-flow__node-person')
      .filter({ hasText: '千鹤' })
      .getAttribute('style'),
  )
  expect(afterReload).toBe(afterDrag)

  // 导出 JSON
  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出', exact: true }).click(),
  ])
  const jsonPath = test.info().outputPath('e2e-project.json')
  await jsonDownload.saveAs(jsonPath)
  const exported = JSON.parse(await readFile(jsonPath, 'utf8')) as {
    schemaVersion: number
    project: { name: string }
    groups: unknown[]
    persons: unknown[]
    relations: unknown[]
    layouts: unknown[]
  }
  // v2：人物新增可选 gender 字段
  expect(exported.schemaVersion).toBe(2)
  expect(exported.project.name).toBe('E2E 验收小说')
  expect(exported.groups).toHaveLength(GROUPS.length)
  expect(exported.persons).toHaveLength(PERSONS.length)
  expect(exported.relations).toHaveLength(RELATIONS.length)
  expect(exported.layouts).toHaveLength(PERSONS.length)

  // 导出 SVG
  const [svgDownload] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出图片' }).click()
      await page.getByRole('button', { name: /SVG 矢量图/ }).click()
    })(),
  ])
  const svgPath = test.info().outputPath('e2e-graph.svg')
  await svgDownload.saveAs(svgPath)
  const svg = await readFile(svgPath, 'utf8')
  expect(svg).toContain('<svg')
  expect(svg).toContain('千鹤')

  // 导出 PNG（由同一份 SVG 光栅化）
  const [pngDownload] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出图片' }).click()
      await page.getByRole('button', { name: /PNG 图片/ }).click()
    })(),
  ])
  const pngPath = test.info().outputPath('e2e-graph.png')
  await pngDownload.saveAs(pngPath)
  const png = await readFile(pngPath)
  expect(png.byteLength).toBeGreaterThan(10_000)
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG')

  // 换一个项目后，用刚才的 JSON 恢复
  await createProject(page, 'JSON 恢复验证')
  await expect(page.getByText('还没有人物')).toBeVisible()
  await importProjectFile(page, jsonPath)

  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《E2E 验收小说》')
  await expect(page.locator('.react-flow__node-person')).toHaveCount(PERSONS.length)
  await expect(page.locator('.react-flow__edge')).toHaveCount(RELATIONS.length)
})

test('30 人物 / 5 群体 / 40 关系的数据可读', async ({ page }) => {
  await page.goto('/')
  await importProjectFile(page, 'docs/fixtures/large-project.json')

  await expect(page.locator('.react-flow__node-person')).toHaveCount(30)
  await expect(page.locator('.react-flow__edge')).toHaveCount(40)
  await expect(page.locator('.react-flow__node-groupRegion')).toHaveCount(5)

  await page.getByRole('button', { name: '适应视图' }).click()

  const boxes = await page.locator('.react-flow__node-person').evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect()
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    }),
  )
  const overlaps: string[] = []
  for (let first = 0; first < boxes.length; first++) {
    for (let second = first + 1; second < boxes.length; second++) {
      const a = boxes[first]!
      const b = boxes[second]!
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
      if (overlapX > 1 && overlapY > 1) overlaps.push(`${first}-${second}`)
    }
  }
  expect(overlaps).toEqual([])

  const covered = await page.evaluate(() => {
    const nodeRects = Array.from(document.querySelectorAll('.react-flow__node-person')).map(
      (element) => element.getBoundingClientRect(),
    )
    let count = 0
    for (const label of document.querySelectorAll('.nm-edge-label')) {
      const rect = label.getBoundingClientRect()
      const hit = nodeRects.some(
        (node) =>
          Math.min(rect.right, node.right) - Math.max(rect.left, node.left) > 1 &&
          Math.min(rect.bottom, node.bottom) - Math.max(rect.top, node.top) > 1,
      )
      if (hit) count += 1
    }
    return count
  })
  expect(covered).toBe(0)
})

test('损坏的 JSON 不会破坏当前项目', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.react-flow__node-person')).toHaveCount(20)

  const brokenPath = test.info().outputPath('broken.json')
  await writeFile(brokenPath, JSON.stringify({ schemaVersion: 1, project: null }), 'utf8')

  await page.getByLabel('选择要导入的 JSON 文件').setInputFiles(brokenPath)
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText('无法导入这个文件')
  await expect(dialog).toContainText('当前项目没有任何改动')
  await dialog.getByRole('button', { name: '关闭', exact: true }).click()

  await expect(page.locator('.react-flow__node-person')).toHaveCount(20)
  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《你杀了谁》')
})

test('项目管理的重命名、切换与删除', async ({ page }) => {
  await page.goto('/')
  await createProject(page, '项目甲')
  await createPerson(page, '甲人物')

  // 重命名
  await page.getByRole('button', { name: '项目菜单' }).click()
  await page.getByRole('button', { name: '重命名当前项目' }).click()
  const input = page.getByLabel('项目名称')
  await input.fill('项目甲改')
  await input.press('Enter')
  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《项目甲改》')

  // 新建第二个项目 → 数据隔离（0 人物）
  await createProject(page, '项目乙')
  await expect(page.getByText('还没有人物')).toBeVisible()

  // 切回甲 → 1 人物
  await page.getByRole('button', { name: '项目菜单' }).click()
  await page
    .getByRole('list', { name: '项目列表' })
    .getByRole('button', { name: /项目甲改/ })
    .click()
  await expect(page.locator('.react-flow__node-person')).toHaveCount(1)
  await expect(sidebar(page).getByRole('button', { name: /^甲人物/ })).toBeVisible()

  // 删除当前项目 → 打开剩余的项目乙
  await page.getByRole('button', { name: '项目菜单' }).click()
  await page.getByRole('button', { name: '删除当前项目' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('删除《项目甲改》？')
  await confirm.getByRole('button', { name: '删除项目', exact: true }).click()
  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《项目乙》')

  // 删除项目乙 → 打开初始示例项目
  await page.getByRole('button', { name: '项目菜单' }).click()
  await page.getByRole('button', { name: '删除当前项目' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '删除项目', exact: true }).click()
  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《你杀了谁》')

  // 删除最后一个项目 → 自动创建空白项目
  await page.getByRole('button', { name: '项目菜单' }).click()
  await page.getByRole('button', { name: '删除当前项目' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '删除项目', exact: true }).click()
  await expect(page.getByRole('button', { name: '项目菜单' })).toContainText('《未命名项目》')
  await expect(page.getByText('还没有人物')).toBeVisible()
})
