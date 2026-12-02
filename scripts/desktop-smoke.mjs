/**
 * 桌面端验收脚本（Windows）。
 *
 * 对已安装的 CastWeave 做黑盒检查：
 *  1. 用文件关联参数启动，确认启动时打开项目并弹出导入确认；
 *  2. 导入后确认项目与人数；
 *  3. 运行中再次用文件关联启动第二个实例，确认单实例转交路径；
 *  4. 关闭并重新启动，确认数据持久化。
 *
 * 依赖 @playwright/test 的 connectOverCDP（不下载浏览器），
 * 通过 WebView2 的远程调试端口驱动窗口。
 *
 * 用法：node scripts/desktop-smoke.mjs [CastWeave.exe 路径]
 */
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { chromium } from '@playwright/test'

const exe =
  process.argv[2] ??
  path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'CastWeave', 'castweave.exe')
const port = 9333
const sample = path.resolve('docs/projects/youkilledwho.json')
const projectFile = path.join(os.tmpdir(), `castweave-desktop-${Date.now()}.castweave`)
const secondFile = path.join(os.tmpdir(), `castweave-second-${Date.now()}.castweave`)

if (!fs.existsSync(exe)) {
  console.error(`找不到可执行文件：${exe}`)
  process.exit(1)
}
if (!fs.existsSync(sample)) {
  console.error(`找不到示例项目：${sample}`)
  process.exit(1)
}
fs.copyFileSync(sample, projectFile)
fs.copyFileSync(sample, secondFile)

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

function launch(args = []) {
  return spawn(exe, args, {
    cwd: os.tmpdir(),
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
    },
    stdio: 'ignore',
  })
}

function stop(child) {
  try {
    execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } catch {
    // 进程可能已经退出
  }
}

async function waitForCdp(timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (response.ok) return
    } catch {
      // 尚未就绪
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('WebView2 远程调试端口未就绪')
}

async function connect() {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
  const context = browser.contexts()[0]
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    const page = context.pages().find((item) => !item.url().startsWith('devtools://'))
    if (page) {
      try {
        await page.locator('header').waitFor({ timeout: 5_000 })
        return { browser, page }
      } catch {
        // 页面还在加载
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('未找到已加载完成的应用页面')
}

/** 等待画布完成首次布局：人物/关系计数条出现 */
async function waitForGraph(page) {
  await page
    .getByText(/20\s*人物/)
    .first()
    .waitFor({ timeout: 60_000 })
  const nodes = await page.locator('.react-flow__node').count()
  return nodes
}

async function readStoredProjects(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('novelmap')
    const database = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const names = Array.from(database.objectStoreNames)
      if (!names.includes('projects')) return []
      const tx = database.transaction('projects', 'readonly')
      const store = tx.objectStore('projects')
      const rows = await new Promise((resolve, reject) => {
        const all = store.getAll()
        all.onsuccess = () => resolve(all.result)
        all.onerror = () => reject(all.error)
      })
      return rows.map((row) => row.project?.name ?? row.id)
    } finally {
      database.close()
    }
  })
}

let child = launch([projectFile])
let browser
try {
  await waitForCdp()
  const session = await connect()
  browser = session.browser
  let page = session.page

  check('启动后界面加载完成', await page.getByText('CastWeave').first().isVisible())

  // 启动时文件关联：路径由启动参数传入
  await page.getByText('导入并替换当前项目？').waitFor({ timeout: 30_000 })
  check('启动时文件关联打开项目文件', true, path.basename(projectFile))

  await page.getByRole('button', { name: '导入并替换' }).click()
  await page.getByText('《你杀了谁》').first().waitFor({ timeout: 30_000 })
  const nodeCount = await waitForGraph(page)
  check('导入后项目与画布正确', nodeCount >= 25, `React Flow 节点 ${nodeCount} 个`)

  // 运行中再次双击：第二个实例把路径转交已运行窗口
  const second = spawn(exe, [secondFile], {
    cwd: os.tmpdir(),
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
    },
    stdio: 'ignore',
  })
  // 立即登记退出事件：等对话框出现后再监听会错过早已触发的事件
  const secondExited = new Promise((resolve) => second.once('exit', () => resolve(true)))
  await page.getByText('导入并替换当前项目？').waitFor({ timeout: 30_000 })
  check('运行中文件关联转交到已运行实例', true, path.basename(secondFile))
  const forwarded =
    second.exitCode !== null ||
    (await Promise.race([
      secondExited,
      new Promise((resolve) => setTimeout(() => resolve(false), 5_000)),
    ]))
  check('单实例转交后第二个进程退出', forwarded)
  await page.getByRole('button', { name: '取消' }).click()

  const stored = await readStoredProjects(page)
  check('项目写入 IndexedDB', stored.includes('你杀了谁'), stored.join(', '))

  // 导出写入链路：前端把 Blob 转 base64 交给 Rust 命令，落盘内容应与源文件一致
  const target = path.join(os.tmpdir(), `castweave-write-${Date.now()}.castweave`)
  const payload = fs.readFileSync(sample)
  await page.evaluate(
    ({ filePath, dataBase64 }) =>
      window.__TAURI_INTERNALS__.invoke('write_file_base64', {
        path: filePath,
        dataBase64,
      }),
    { filePath: target, dataBase64: payload.toString('base64') },
  )
  check('导出写入命令可用', fs.readFileSync(target).equals(payload), path.basename(target))
  fs.rmSync(target, { force: true })

  stop(child)
  await browser.close().catch(() => {})
  // 等单实例互斥量释放，避免重启进程被旧实例接管后退出
  await new Promise((resolve) => setTimeout(resolve, 1_500))

  // 重新启动：数据应恢复
  child = launch()
  await waitForCdp()
  const restarted = await connect()
  browser = restarted.browser
  page = restarted.page
  await page.getByText('《你杀了谁》').first().waitFor({ timeout: 60_000 })
  const restoredNodes = await waitForGraph(page)
  check('重启后项目与画布恢复', restoredNodes >= 25, `React Flow 节点 ${restoredNodes} 个`)

  // 核心操作不依赖远程服务器：页面资源应全部来自 tauri 协议
  const remote = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter(
        (url) =>
          !url.startsWith('tauri://') &&
          !url.startsWith('http://tauri.localhost') &&
          !url.startsWith('http://ipc.localhost') &&
          !url.startsWith('data:') &&
          !url.startsWith('blob:'),
      ),
  )
  check('无远程静态资源依赖', remote.length === 0, remote.slice(0, 3).join(', '))
} catch (error) {
  check('脚本执行完成', false, error instanceof Error ? error.message : String(error))
} finally {
  stop(child)
  if (browser) await browser.close().catch(() => {})
  fs.rmSync(projectFile, { force: true })
  fs.rmSync(secondFile, { force: true })
}

const failed = results.filter((item) => !item.ok)
console.log(`\n${results.length - failed.length}/${results.length} 项通过`)
process.exit(failed.length === 0 ? 0 : 1)
