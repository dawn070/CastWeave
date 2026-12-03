import { toast } from 'sonner'

import { readActiveProjectId, writeActiveProjectId } from '@/database/active-project'
import {
  loadStoredProject,
  loadStoredProjectById,
  saveBackup,
  saveStoredProject,
} from '@/database/project-repository'
import type { StoredProject } from '@/database/db'
import { mockProject, mockRelations } from '@/data/mock-data'
import {
  CURRENT_SCHEMA_VERSION,
  toProjectFile,
  validateProjectFile,
  type CastWeaveProject,
} from '@/lib/project-file'
import { applySnapshot, currentSnapshot } from '@/services/project-snapshot'
import { usePersistenceStore } from '@/stores/persistence-store'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

/**
 * 自动保存与刷新恢复。
 *
 * - 启动：优先用 localStorage 里比数据库更新的同步日志（上次页面被关闭前最后写入），
 *   其次读取 IndexedDB；有数据就校验后恢复，没有就写入当前（示例）项目；
 * - 运行：业务数据修改立即落盘（并同步写日志）；拖动坐标与视口等高频变化防抖 600 ms；
 * - 损坏：校验失败的本地数据先备份，再以示例数据启动，绝不直接崩溃；
 * - 多标签页：另一个标签页保存时提示一次，避免无提示地互相覆盖。
 *
 * 为什么需要同步日志：IndexedDB 写入是异步的，用户改完立刻关闭/刷新页面时事务可能来不及提交。
 * localStorage 的写入是同步的，能在卸载前完成；保存成功后日志随即清除，正常路径不产生额外写入。
 */

const DEBOUNCE_MS = 600
const NOTICE_INTERVAL_MS = 10_000
const PENDING_KEY = 'novelmap:pending-snapshot'
/** 日志只是兜底，项目过大时跳过（IndexedDB 仍是主存储） */
const MAX_JOURNAL_CHARS = 1024 * 1024
const TAB_ID =
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

let running = false
let timer: ReturnType<typeof setTimeout> | null = null
let unsubscribeProject: (() => void) | null = null
let unsubscribeUi: (() => void) | null = null
let channel: BroadcastChannel | null = null
let queue: Promise<void> = Promise.resolve()
let lastNoticeAt = 0
let failureNotified = false
let journalVersion = 0
/** 启动时读不出本地数据：本次会话停止写入，避免示例数据覆盖已有项目 */
let storageUnavailable = false

export async function startPersistence(): Promise<void> {
  if (running) return
  running = true
  usePersistenceStore.setState({ status: 'loading' })
  try {
    await restoreOrSeed()
  } catch (error) {
    // 读不出已有数据时绝不继续自动保存：当前内存里是示例数据，
    // 一旦写回数据库就会覆盖用户的项目。宁可本次会话不保存，让用户刷新重试。
    storageUnavailable = true
    usePersistenceStore.setState({ status: 'load-error' })
    notifyLoadFailure(error)
    return
  }
  subscribe()
  listenForOtherTabs()
  window.addEventListener('pagehide', handlePageHide)
  document.addEventListener('visibilitychange', handleVisibility)
}

/** 立即落盘（导入后、页面隐藏时调用）；重复调用按顺序执行，最后一次快照胜出 */
export async function flushSave(): Promise<void> {
  clearTimer()
  await persist(currentSnapshot())
}

export function stopPersistence(): void {
  running = false
  storageUnavailable = false
  clearTimer()
  unsubscribeProject?.()
  unsubscribeUi?.()
  unsubscribeProject = null
  unsubscribeUi = null
  channel?.close()
  channel = null
  window.removeEventListener('pagehide', handlePageHide)
  document.removeEventListener('visibilitychange', handleVisibility)
}

async function restoreOrSeed(): Promise<void> {
  // 多项目：优先恢复上次打开的那个项目；记录缺失时退回最近保存的项目
  const activeId = readActiveProjectId()
  const stored = activeId
    ? ((await loadStoredProjectById(activeId)) ?? (await loadStoredProject()))
    : await loadStoredProject()
  const pending = readJournal()

  // 同步日志比数据库新：说明上次关闭/刷新时数据库还没写完，用日志恢复。
  // 日志带项目 ID，只有与要恢复的项目一致时才采用，避免打开 A 却恢复 B。
  const journalMatches =
    pending !== null && (stored === null || !pending.projectId || pending.projectId === stored.id)

  if (pending && journalMatches && (!stored || pending.savedAt > Date.parse(stored.savedAt))) {
    const parsed = validateProjectFile(pending.file)
    if (parsed.ok) {
      const restored = withSampleRelations(parsed.value)
      writeActiveProjectId(restored.project.id)
      applySnapshot(restored)
      removeJournal()
      await persist(currentSnapshot())
      return
    }
    removeJournal()
  } else if (pending) {
    // 数据库已包含更新的数据，或日志属于另一个项目：日志是残留
    removeJournal()
  }

  if (!stored) {
    writeActiveProjectId(useProjectStore.getState().project.id)
    await persist(currentSnapshot())
    toast.info(
      '这是内置示例项目《你杀了谁》：人物与关系均为演示数据，可直接编辑，也可从项目菜单新建自己的项目。',
      { duration: 8000 },
    )
    return
  }

  if (!hasCoreArrays(stored)) {
    await saveBackup('corrupt', stored)
    toast.warning('本地数据不完整，已保留备份并以示例数据启动。')
    writeActiveProjectId(useProjectStore.getState().project.id)
    await persist(currentSnapshot())
    return
  }

  const parsed = validateProjectFile(stored)
  if (!parsed.ok) {
    await saveBackup('corrupt', stored)
    toast.warning(`本地数据无法读取（${parsed.errors[0]}），已保留备份并以示例数据启动。`)
    writeActiveProjectId(useProjectStore.getState().project.id)
    await persist(currentSnapshot())
    return
  }

  const restored = withSampleRelations(parsed.value)
  const sampleRepaired = restored !== parsed.value
  const needsMigration = stored.schemaVersion !== CURRENT_SCHEMA_VERSION
  if (needsMigration || sampleRepaired) await saveBackup('migration', stored)

  writeActiveProjectId(restored.project.id)
  applySnapshot(restored)
  if (needsMigration || sampleRepaired) await persist(currentSnapshot())
}

/**
 * 早期安装包把示例项目以「零关系」写入了本地数据库，升级后会看到空画布。
 * 只有仍是未编辑过的内置示例（ID、名称、更新时间都未变且没有关系）才补全示例关系，
 * 并清空坐标让画布按完整关系重新布局；用户编辑过的项目一律不动。
 */
function withSampleRelations(value: CastWeaveProject): CastWeaveProject {
  const untouched =
    value.project.id === mockProject.id &&
    value.project.name === mockProject.name &&
    value.project.updatedAt === mockProject.updatedAt &&
    value.relations.length === 0
  if (!untouched) return value
  return {
    ...value,
    relations: mockRelations.map((relation) => ({ ...relation })),
    layouts: [],
    viewState: { ...value.viewState, viewport: null },
  }
}

function hasCoreArrays(stored: StoredProject): boolean {
  return (
    Array.isArray(stored.groups) && Array.isArray(stored.persons) && Array.isArray(stored.relations)
  )
}

function subscribe(): void {
  unsubscribeProject = useProjectStore.subscribe((state, previous) => {
    const businessChanged =
      state.project !== previous.project ||
      state.groups !== previous.groups ||
      state.persons !== previous.persons ||
      state.relations !== previous.relations
    if (businessChanged) {
      // 人物/群体/关系/项目时间戳的修改是离散操作：立即落盘，
      // 避免「改完立刻关页面」落进防抖窗口。拖动结束会刷新 updatedAt，同样立即保存。
      void persist(currentSnapshot())
      return
    }
    if (state.layouts === previous.layouts) return
    // 拖动中的坐标变化频率高，防抖后统一保存
    scheduleSave()
  })

  unsubscribeUi = useUiStore.subscribe((state, previous) => {
    if (
      state.viewport === previous.viewport &&
      state.collapsedGroupIds === previous.collapsedGroupIds
    ) {
      return
    }
    scheduleSave()
  })
}

function scheduleSave(): void {
  clearTimer()
  timer = setTimeout(() => {
    timer = null
    void persist(currentSnapshot())
  }, DEBOUNCE_MS)
}

function clearTimer(): void {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
}

/** 串行写入：拖动、连续编辑不会并发打乱保存顺序 */
function persist(snapshot: CastWeaveProject): Promise<void> {
  if (storageUnavailable) return Promise.resolve()
  // 先同步写日志（关闭页面时也能保住这一次修改），再排进异步写入队列
  const version = writeJournal(snapshot)
  queue = queue.then(async () => {
    usePersistenceStore.setState({ status: 'saving' })
    try {
      await saveStoredProject(snapshot)
      clearJournal(version)
      failureNotified = false
      usePersistenceStore.setState({
        status: 'saved',
        lastSavedAt: new Date().toISOString(),
      })
      channel?.postMessage({ type: 'saved', tabId: TAB_ID })
    } catch (error) {
      usePersistenceStore.setState({ status: 'error' })
      notifyStorageFailure(error)
    }
  })
  return queue
}

/** 返回本次日志的版本号；跳过大项目或存储不可用时返回 null */
function writeJournal(snapshot: CastWeaveProject): number | null {
  try {
    const text = JSON.stringify({
      savedAt: Date.now(),
      projectId: snapshot.project.id,
      file: toProjectFile(snapshot),
    })
    if (text.length > MAX_JOURNAL_CHARS) return null
    journalVersion += 1
    localStorage.setItem(PENDING_KEY, text)
    return journalVersion
  } catch {
    // 隐私模式等禁用 localStorage 的场景：IndexedDB 仍然是主存储
    return null
  }
}

/** 只有没有更新的日志写入时才清除，避免删掉尚未落盘的后续修改 */
function clearJournal(version: number | null): void {
  if (version === null || version !== journalVersion) return
  try {
    localStorage.removeItem(PENDING_KEY)
  } catch {
    // 忽略：下次启动时日志会被数据库时间戳判定为过期
  }
}

function readJournal(): { savedAt: number; projectId: string | null; file: unknown } | null {
  try {
    const text = localStorage.getItem(PENDING_KEY)
    if (!text) return null
    const parsed = JSON.parse(text) as { savedAt?: unknown; projectId?: unknown; file?: unknown }
    if (typeof parsed.savedAt !== 'number' || !Number.isFinite(parsed.savedAt)) return null
    return {
      savedAt: parsed.savedAt,
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId : null,
      file: parsed.file,
    }
  } catch {
    return null
  }
}

function removeJournal(): void {
  try {
    localStorage.removeItem(PENDING_KEY)
  } catch {
    // 忽略
  }
}

function listenForOtherTabs(): void {
  if (typeof BroadcastChannel === 'undefined') return
  channel = new BroadcastChannel('novelmap')
  channel.onmessage = (event: MessageEvent<unknown>) => {
    const data = event.data as { type?: unknown; tabId?: unknown } | null
    if (data?.type !== 'saved' || data.tabId === TAB_ID) return
    const now = Date.now()
    if (now - lastNoticeAt < NOTICE_INTERVAL_MS) return
    lastNoticeAt = now
    toast.warning('另一个标签页刚刚保存了项目数据，当前页面可能已过期。')
  }
}

function handlePageHide(): void {
  void flushSave()
}

function handleVisibility(): void {
  if (document.visibilityState === 'hidden') void flushSave()
}

function notifyStorageFailure(error: unknown): void {
  if (failureNotified) return
  failureNotified = true
  console.warn('本地存储不可用：', error)
  toast.error('无法写入本地存储，本次修改只会保留在当前页面。')
}

function notifyLoadFailure(error: unknown): void {
  console.warn('读取本地数据失败：', error)
  toast.error('无法读取本地数据，已停止自动保存以免覆盖已有项目。请刷新页面重试。', {
    duration: 8000,
  })
}
