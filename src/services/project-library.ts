import { writeActiveProjectId } from '@/database/active-project'
import { flushSave } from '@/database/autosave'
import type { StoredProject } from '@/database/db'
import {
  deleteStoredProject,
  listStoredProjects,
  loadStoredProjectById,
  saveBackup,
} from '@/database/project-repository'
import { createId } from '@/lib/id'
import {
  CURRENT_SCHEMA_VERSION,
  validateProjectFile,
  type CastWeaveProject,
} from '@/lib/project-file'
import { applySnapshot, currentSnapshot } from '@/services/project-snapshot'
import { useProjectStore } from '@/stores/project-store'
import { isEditDirty, useUiStore } from '@/stores/ui-store'
import type { Project } from '@/types/models'

/**
 * 多项目管理：一个项目对应一本小说（任务书 §4.1）。
 *
 * - 新建：先落盘当前项目，再切换到空白项目；不同项目在 IndexedDB 中各占一行；
 * - 切换：先落盘当前项目，再按 ID 读取目标任务并校验，失败时不改动当前项目；
 * - 重命名：只改当前项目名称，名称在全部项目间唯一；
 * - 删除：二次确认由界面负责；删除当前项目后打开最近项目，没有剩余则新建空白项目。
 *
 * 所有会切换项目的操作都先检查未保存的编辑，避免静默丢弃草稿。
 */

export const MAX_PROJECT_NAME_LENGTH = 60
const UNTITLED = '未命名项目'

export interface ProjectSummary {
  id: string
  name: string
  persons: number
  groups: number
  relations: number
  updatedAt: string
}

export type ProjectActionResult = { ok: true } | { ok: false; error: string }
export type CreateProjectResult = { ok: true; value: Project } | { ok: false; error: string }

export async function listProjectSummaries(): Promise<ProjectSummary[]> {
  const rows = await listStoredProjects()
  return rows
    .map((row) => ({
      id: row.id,
      name: row.project.name,
      persons: row.persons.length,
      groups: row.groups.length,
      relations: row.relations.length,
      updatedAt: row.project.updatedAt,
    }))
    .sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))
}

export function emptyProjectSnapshot(name: string): CastWeaveProject {
  const now = new Date().toISOString()
  return {
    project: {
      id: createId('project'),
      name: name.trim(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
    },
    groups: [],
    persons: [],
    relations: [],
    layouts: [],
    viewState: { viewport: null, collapsedGroupIds: [] },
  }
}

export async function createProject(name: string): Promise<CreateProjectResult> {
  const blocked = guardUnsavedEdit()
  if (blocked) return { ok: false, error: blocked }

  try {
    const rows = await listStoredProjects()
    const error = validateProjectName(name, rows)
    if (error) return { ok: false, error }

    await flushSave()
    const snapshot = emptyProjectSnapshot(name)
    writeActiveProjectId(snapshot.project.id)
    applySnapshot(snapshot)
    await flushSave()
    return { ok: true, value: snapshot.project }
  } catch (error) {
    return failure(error, '新建项目')
  }
}

export async function switchProject(id: string): Promise<ProjectActionResult> {
  if (useProjectStore.getState().project.id === id) return { ok: true }

  const blocked = guardUnsavedEdit()
  if (blocked) return { ok: false, error: blocked }

  try {
    await flushSave()
    const stored = await loadStoredProjectById(id)
    if (!stored) return { ok: false, error: '项目不存在或已被删除' }

    const parsed = validateProjectFile(stored)
    if (!parsed.ok) return { ok: false, error: `项目数据无法读取：${parsed.errors[0]}` }

    writeActiveProjectId(parsed.value.project.id)
    applySnapshot(parsed.value)
    return { ok: true }
  } catch (error) {
    return failure(error, '打开项目')
  }
}

export async function renameProject(name: string): Promise<ProjectActionResult> {
  const current = useProjectStore.getState().project
  const trimmed = name.trim()
  if (trimmed === current.name) return { ok: true }

  try {
    const rows = await listStoredProjects()
    const error = validateProjectName(trimmed, rows, current.id)
    if (error) return { ok: false, error }

    useProjectStore.getState().renameProject(trimmed)
    await flushSave()
    return { ok: true }
  } catch (error) {
    return failure(error, '重命名项目')
  }
}

export async function deleteProject(id: string): Promise<ProjectActionResult> {
  const isCurrent = useProjectStore.getState().project.id === id
  const blocked = guardUnsavedEdit()
  if (blocked) return { ok: false, error: blocked }

  try {
    // 先排空写入队列：否则删除后仍有排队中的保存会把项目写回来
    await flushSave()
    // 删除是高危操作：先留一份可人工恢复的备份；备份失败不阻断删除
    try {
      const deleted = isCurrent ? currentSnapshot() : await loadStoredProjectById(id)
      if (deleted) await saveBackup('delete-project', deleted)
    } catch {
      // 仅提示层面的安全网，不影响删除本身
    }
    await deleteStoredProject(id)
    if (!isCurrent) return { ok: true }

    const remaining = await listStoredProjects()
    for (const row of remaining.sort((first, second) =>
      second.savedAt.localeCompare(first.savedAt),
    )) {
      const parsed = validateProjectFile(row)
      if (!parsed.ok) continue
      writeActiveProjectId(parsed.value.project.id)
      applySnapshot(parsed.value)
      return { ok: true }
    }

    // 没有可打开的项目：给一个空白项目，而不是把示例数据当作新项目
    const rows = await listStoredProjects()
    const snapshot = emptyProjectSnapshot(nextUntitledName(rows))
    writeActiveProjectId(snapshot.project.id)
    applySnapshot(snapshot)
    await flushSave()
    return { ok: true }
  } catch (error) {
    return failure(error, '删除项目')
  }
}

/**
 * 导入并替换当前项目：沿用 JSON 里的项目 ID。
 * 旧项目的存储行在导入成功后再删除，导入失败不会丢数据。
 */
export async function replaceCurrentProject(snapshot: CastWeaveProject): Promise<void> {
  const previousId = useProjectStore.getState().project.id
  const importedId = snapshot.project.id

  writeActiveProjectId(importedId)
  applySnapshot(snapshot)
  await flushSave()
  if (previousId !== importedId) {
    await deleteStoredProject(previousId)
  }
}

function failure(error: unknown, action: string): { ok: false; error: string } {
  return {
    ok: false,
    error: `${action}失败：${error instanceof Error ? error.message : '浏览器存储不可用'}`,
  }
}

function guardUnsavedEdit(): string | null {
  return isEditDirty(useUiStore.getState().edit)
    ? '当前有未保存的人物或群体修改，请先保存或取消'
    : null
}

function validateProjectName(
  name: string,
  rows: StoredProject[],
  currentId?: string,
): string | null {
  const trimmed = name.trim()
  if (!trimmed) return '请输入小说名称'
  if (trimmed.length > MAX_PROJECT_NAME_LENGTH) {
    return `小说名称不超过 ${MAX_PROJECT_NAME_LENGTH} 个字符`
  }
  const normalized = trimmed.toLowerCase()
  const duplicate = rows.some(
    (row) => row.id !== currentId && row.project.name.trim().toLowerCase() === normalized,
  )
  return duplicate ? '已存在同名项目' : null
}

function nextUntitledName(rows: StoredProject[]): string {
  const names = new Set(rows.map((row) => row.project.name.trim()))
  if (!names.has(UNTITLED)) return UNTITLED
  let index = 2
  while (names.has(`${UNTITLED} ${index}`)) index += 1
  return `${UNTITLED} ${index}`
}
