import { castweaveDb, type StoredBackup, type StoredProject } from '@/database/db'
import { CURRENT_SCHEMA_VERSION, type CastWeaveProject } from '@/lib/project-file'

/**
 * 项目仓库：唯一直接访问 IndexedDB 的模块（技术选型 §6.1）。
 * 业务层只调用这里的函数，不直接操作 Dexie 表。
 */

/** 自动备份保留份数：超出后从最旧的开始删 */
export const BACKUP_LIMIT = 5

/** 最近保存的项目（没有活跃项目记录时的兜底） */
export async function loadStoredProject(): Promise<StoredProject | null> {
  const rows = await castweaveDb.projects.toArray()
  if (rows.length === 0) return null
  return rows.reduce((latest, row) => (row.savedAt > latest.savedAt ? row : latest))
}

export async function loadStoredProjectById(id: string): Promise<StoredProject | null> {
  return (await castweaveDb.projects.get(id)) ?? null
}

export async function listStoredProjects(): Promise<StoredProject[]> {
  return castweaveDb.projects.toArray()
}

export async function deleteStoredProject(id: string): Promise<void> {
  await castweaveDb.projects.delete(id)
}

/** 保存一个项目快照；不同项目各自一行，互不覆盖 */
export async function saveStoredProject(snapshot: CastWeaveProject): Promise<void> {
  const record: StoredProject = {
    id: snapshot.project.id,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    ...snapshot,
    project: { ...snapshot.project, schemaVersion: CURRENT_SCHEMA_VERSION },
  }

  await castweaveDb.projects.put(record)
}

/**
 * 写一份备份。reason 用于区分来源：import / migration / corrupt。
 * 原始数据可能是未通过校验的任意 JSON，所以 data 不做类型约束。
 */
export async function saveBackup(reason: string, data: unknown): Promise<void> {
  await castweaveDb.transaction('rw', castweaveDb.backups, async () => {
    await castweaveDb.backups.add({ reason, createdAt: new Date().toISOString(), data })
    const all = await castweaveDb.backups.orderBy('id').toArray()
    const overflow = all.slice(0, Math.max(0, all.length - BACKUP_LIMIT))
    if (overflow.length > 0) {
      await castweaveDb.backups.bulkDelete(overflow.flatMap((row) => (row.id ? [row.id] : [])))
    }
  })
}

/** 备份按时间升序返回，供文档中的人工恢复流程与测试使用 */
export async function listBackups(): Promise<StoredBackup[]> {
  return castweaveDb.backups.orderBy('id').toArray()
}
