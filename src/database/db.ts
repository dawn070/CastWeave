import Dexie, { type Table } from 'dexie'

import type { ViewState } from '@/lib/project-file'
import type { Group, NodeLayout, Person, Project, Relation } from '@/types/models'

/**
 * IndexedDB（Dexie）结构。
 *
 * 多项目：projects 表一行一个项目快照，键是 project.id；当前打开的项目由
 * localStorage 的 `novelmap:active-project` 指定（见 active-project.ts）。
 * 备份表保存「导入 / 迁移 / 本地数据损坏」前的原始快照，只保留最近若干份，
 * 用于人工恢复（技术选型 §7.4）。
 *
 * 数据库名与 `novelmap:*` 键是历史名称（项目原名 NovelMap），改名后继续沿用，
 * 避免已有用户的本地项目、主题与左栏状态丢失；只有显示名改成了 CastWeave。
 */

export interface StoredProject {
  id: string
  schemaVersion: number
  savedAt: string
  project: Project
  groups: Group[]
  persons: Person[]
  relations: Relation[]
  layouts: NodeLayout[]
  viewState: ViewState
}

export interface StoredBackup {
  id?: number
  reason: string
  createdAt: string
  data: unknown
}

class CastWeaveDatabase extends Dexie {
  projects!: Table<StoredProject, string>
  backups!: Table<StoredBackup, number>

  constructor(name = 'novelmap') {
    super(name)
    this.version(1).stores({
      projects: 'id, savedAt',
      backups: '++id, reason, createdAt',
    })
  }
}

export const castweaveDb = new CastWeaveDatabase()
