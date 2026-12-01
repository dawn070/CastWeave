import type {
  Gender,
  Group,
  GroupType,
  NodeLayout,
  Person,
  Project,
  Relation,
} from '@/types/models'

/**
 * 项目文件：IndexedDB 存储与 JSON 导入导出共用同一种结构。
 *
 * 导出时从数据模型生成（技术选型 §7.1），导入时按 §7.3 的顺序校验：
 * 解析 → 版本 → 字段与类型 → ID 唯一 → 引用完整。
 * 任何一步失败都只返回错误列表，不会触碰现有项目；写入由调用方在校验通过后再做。
 */

/** 当前数据格式版本。结构变化时 +1，并在 MIGRATIONS 里补一条连续迁移 */
export const CURRENT_SCHEMA_VERSION = 2

export interface ViewportState {
  x: number
  y: number
  zoom: number
}

export interface ViewState {
  viewport: ViewportState | null
  collapsedGroupIds: string[]
}

/** 一个项目在内存与存储中的完整业务数据（不含文件元信息） */
export interface CastWeaveProject {
  project: Project
  groups: Group[]
  persons: Person[]
  relations: Relation[]
  layouts: NodeLayout[]
  viewState: ViewState
}

export type ProjectData = Pick<
  CastWeaveProject,
  'project' | 'groups' | 'persons' | 'relations' | 'layouts'
>

export interface ProjectFile extends CastWeaveProject {
  schemaVersion: number
  exportedAt: string
}

export type ParseFailure = { ok: false; errors: string[] }
export type ParseResult = { ok: true; value: CastWeaveProject } | ParseFailure

const GROUP_TYPES: GroupType[] = ['family', 'org', 'school', 'other']
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i
const MAX_RELATION_TYPE_LENGTH = 24
const MAX_REPORTED_ERRORS = 20

/** 迁移函数把 n 版文件就地升级成 n+1 版；必须可重入 */
export type Migration = (file: Record<string, unknown>) => Record<string, unknown>

/**
 * 迁移链：键是「源版本」。
 * v1 → v2 新增可选的人物性别（gender），旧文件没有该字段时按「未知」处理，
 * 因此是纯增量迁移，不需要补默认值。
 */
export const MIGRATIONS: Record<number, Migration> = {
  1: (file) => file,
}

/** 生成导出文件；schemaVersion 以当前版本为准，project 内的字段同步 */
export function toProjectFile(snapshot: CastWeaveProject, exportedAt = new Date()): ProjectFile {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: exportedAt.toISOString(),
    ...snapshot,
    project: { ...snapshot.project, schemaVersion: CURRENT_SCHEMA_VERSION },
  }
}

export function serializeProjectFile(snapshot: CastWeaveProject, exportedAt = new Date()): string {
  return JSON.stringify(toProjectFile(snapshot, exportedAt), null, 2)
}

export function parseProjectFile(text: string): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, errors: ['文件不是合法的 JSON'] }
  }
  return validateProjectFile(raw)
}

/** 版本检查 + 迁移 + 结构与引用校验 */
export function validateProjectFile(raw: unknown): ParseResult {
  const source = recordOf(raw)
  if (!source) return { ok: false, errors: ['文件内容必须是一个 JSON 对象'] }

  const version = readVersion(source)
  if (version === null) {
    return { ok: false, errors: ['缺少有效的 schemaVersion（应为正整数）'] }
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [`文件版本 ${version} 高于当前支持的版本 ${CURRENT_SCHEMA_VERSION}，请升级应用`],
    }
  }

  let migrated: Record<string, unknown>
  try {
    migrated = runMigrations(source, version, CURRENT_SCHEMA_VERSION)
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : '数据迁移失败'],
    }
  }

  return validateBody(migrated)
}

/** 连续执行 from → target 的迁移链，缺任何一环都视为不可恢复 */
export function runMigrations(
  file: Record<string, unknown>,
  from: number,
  target: number,
  migrations: Record<number, Migration> = MIGRATIONS,
): Record<string, unknown> {
  let current = file
  for (let version = from; version < target; version++) {
    const migrate = migrations[version]
    if (!migrate) throw new Error(`缺少 ${version} → ${version + 1} 的数据迁移函数`)
    current = migrate(current)
  }
  return current
}

function validateBody(raw: Record<string, unknown>): ParseResult {
  const log = new IssueLog()
  const projectId = readProject(raw.project, log)

  const groups = readGroups(raw.groups, projectId, log)
  const persons = readPersons(raw.persons, projectId, groups, log)
  const relations = readRelations(raw.relations, projectId, persons, log)
  const layouts = readLayouts(raw.layouts, projectId, persons, log)
  const viewState = readViewState(raw.viewState, groups)

  if (log.failed || !projectId) return log.toResult()

  const project = readProjectValue(raw.project, projectId)
  return {
    ok: true,
    value: {
      project,
      groups,
      persons,
      relations,
      layouts,
      viewState,
    },
  }
}

function readProject(value: unknown, log: IssueLog): string | null {
  const project = recordOf(value)
  if (!project) {
    log.add('缺少 project 对象')
    return null
  }
  const id = nonEmptyString(project.id)
  if (!id) log.add('project.id 必须是非空字符串')
  if (!nonEmptyString(project.name)) log.add('project.name 必须是非空字符串')
  return id
}

function readProjectValue(value: unknown, id: string): Project {
  const project = recordOf(value) ?? {}
  return {
    id,
    name: nonEmptyString(project.name) ?? '未命名项目',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    createdAt: isoOrNow(project.createdAt),
    updatedAt: isoOrNow(project.updatedAt),
  }
}

function readGroups(value: unknown, projectId: string | null, log: IssueLog): Group[] {
  const groups: Group[] = []
  const ids = new Set<string>()

  for (const [index, item] of arrayOf(value, 'groups', log).entries()) {
    const label = `群体 #${index + 1}`
    const source = recordOf(item)
    if (!source) {
      log.add(`${label} 必须是对象`)
      continue
    }
    const id = nonEmptyString(source.id)
    if (!id) {
      log.add(`${label} 缺少 id`)
      continue
    }
    if (ids.has(id)) {
      log.add(`${label} 的 id「${id}」重复`)
      continue
    }
    const name = nonEmptyString(source.name)
    if (!name) log.add(`${label}（${id}）缺少名称`)

    const type = source.type ?? 'other'
    if (!GROUP_TYPES.includes(type as GroupType)) {
      log.add(`${label}（${id}）的 type「${String(type)}」不是有效类型`)
    }

    const color = source.color ?? '#64748b'
    if (typeof color !== 'string' || !COLOR_PATTERN.test(color)) {
      log.add(`${label}（${id}）的颜色必须是 #rrggbb 格式`)
    }

    ids.add(id)
    groups.push({
      id,
      projectId: projectId ?? '',
      name: name ?? id,
      type: GROUP_TYPES.includes(type as GroupType) ? (type as GroupType) : 'other',
      color: typeof color === 'string' && COLOR_PATTERN.test(color) ? color : '#64748b',
    })
  }

  return groups
}

function readPersons(
  value: unknown,
  projectId: string | null,
  groups: Group[],
  log: IssueLog,
): Person[] {
  const groupIds = new Set(groups.map((group) => group.id))
  const persons: Person[] = []
  const ids = new Set<string>()

  for (const [index, item] of arrayOf(value, 'persons', log).entries()) {
    const source = recordOf(item)
    if (!source) {
      log.add(`人物 #${index + 1} 必须是对象`)
      continue
    }
    const id = nonEmptyString(source.id)
    if (!id) {
      log.add(`人物 #${index + 1} 缺少 id`)
      continue
    }
    if (ids.has(id)) {
      log.add(`人物 #${index + 1} 的 id「${id}」重复`)
      continue
    }
    const name = nonEmptyString(source.name)
    if (!name) log.add(`人物 #${index + 1}（${id}）缺少姓名`)

    const aliases = readStringArray(source.aliases, `人物「${name ?? id}」的 aliases`, log)
    const memberships = readStringArray(source.groupIds, `人物「${name ?? id}」的 groupIds`, log)
    for (const groupId of memberships) {
      if (!groupIds.has(groupId)) {
        log.add(`人物「${name ?? id}」引用了不存在的群体「${groupId}」`)
      }
    }

    const description = readText(source.description, `人物「${name ?? id}」的 description`, log)
    const notes = readText(source.notes, `人物「${name ?? id}」的 notes`, log)
    const gender = readGender(source.gender, `人物「${name ?? id}」的 gender`, log)

    ids.add(id)
    persons.push({
      id,
      projectId: projectId ?? '',
      name: name ?? id,
      ...(gender ? { gender } : {}),
      aliases,
      groupIds: memberships.filter((groupId) => groupIds.has(groupId)),
      description,
      notes,
    })
  }

  return persons
}

function readRelations(
  value: unknown,
  projectId: string | null,
  persons: Person[],
  log: IssueLog,
): Relation[] {
  const personIds = new Set(persons.map((person) => person.id))
  const relations: Relation[] = []
  const ids = new Set<string>()

  for (const [index, item] of arrayOf(value, 'relations', log).entries()) {
    const source = recordOf(item)
    if (!source) {
      log.add(`关系 #${index + 1} 必须是对象`)
      continue
    }
    const id = nonEmptyString(source.id)
    if (!id) {
      log.add(`关系 #${index + 1} 缺少 id`)
      continue
    }
    if (ids.has(id)) {
      log.add(`关系 #${index + 1} 的 id「${id}」重复`)
      continue
    }

    const sourceId = nonEmptyString(source.sourceId)
    const targetId = nonEmptyString(source.targetId)
    if (!sourceId || !personIds.has(sourceId)) {
      log.add(`关系 #${index + 1}（${id}）的起点「${String(source.sourceId)}」不存在`)
    }
    if (!targetId || !personIds.has(targetId)) {
      log.add(`关系 #${index + 1}（${id}）的终点「${String(source.targetId)}」不存在`)
    }
    if (sourceId && sourceId === targetId) {
      log.add(`关系 #${index + 1}（${id}）不能连接同一个人物`)
    }

    const type = nonEmptyString(source.type)
    if (!type) log.add(`关系 #${index + 1}（${id}）缺少类型`)
    else if (type.length > MAX_RELATION_TYPE_LENGTH) {
      log.add(`关系 #${index + 1}（${id}）的类型超过 ${MAX_RELATION_TYPE_LENGTH} 字`)
    }

    if (typeof source.directed !== 'boolean') {
      log.add(`关系 #${index + 1}（${id}）的 directed 必须是布尔值`)
    }

    ids.add(id)
    relations.push({
      id,
      projectId: projectId ?? '',
      sourceId: sourceId ?? '',
      targetId: targetId ?? '',
      type: type ?? '',
      directed: source.directed === true,
      notes: readText(source.notes, `关系 #${index + 1}（${id}）的 notes`, log),
    })
  }

  return relations
}

function readLayouts(
  value: unknown,
  projectId: string | null,
  persons: Person[],
  log: IssueLog,
): NodeLayout[] {
  if (value === undefined) return []
  const personIds = new Set(persons.map((person) => person.id))
  const layouts: NodeLayout[] = []
  const seen = new Set<string>()

  for (const [index, item] of arrayOf(value, 'layouts', log).entries()) {
    const source = recordOf(item)
    if (!source) {
      log.add(`坐标 #${index + 1} 必须是对象`)
      continue
    }
    const personId = nonEmptyString(source.personId)
    if (!personId) {
      log.add(`坐标 #${index + 1} 缺少 personId`)
      continue
    }
    if (!personIds.has(personId)) {
      log.add(`坐标 #${index + 1} 引用了不存在的人物「${personId}」`)
      continue
    }
    if (seen.has(personId)) {
      log.add(`人物「${personId}」有多条坐标记录`)
      continue
    }

    const x = finiteNumber(source.x)
    const y = finiteNumber(source.y)
    if (x === null || y === null) {
      log.add(`坐标 #${index + 1}（${personId}）的 x / y 必须是有限数字`)
    }
    if (typeof source.pinned !== 'boolean') {
      log.add(`坐标 #${index + 1}（${personId}）的 pinned 必须是布尔值`)
    }

    seen.add(personId)
    layouts.push({
      personId,
      projectId: projectId ?? '',
      x: x ?? 0,
      y: y ?? 0,
      pinned: source.pinned === true,
    })
  }

  return layouts
}

/** 视图状态只影响展示：坏数据直接丢弃，不阻断业务数据导入 */
function readViewState(value: unknown, groups: Group[]): ViewState {
  const source = recordOf(value)
  const groupIds = new Set(groups.map((group) => group.id))
  return {
    viewport: readViewport(source?.viewport),
    collapsedGroupIds: readStringArray(
      source?.collapsedGroupIds,
      'viewState',
      new IssueLog(),
    ).filter((groupId) => groupIds.has(groupId)),
  }
}

function readViewport(value: unknown): ViewportState | null {
  const source = recordOf(value)
  if (!source) return null
  const x = finiteNumber(source.x)
  const y = finiteNumber(source.y)
  const zoom = finiteNumber(source.zoom)
  if (x === null || y === null || zoom === null || zoom <= 0) return null
  return { x, y, zoom }
}

function readVersion(source: Record<string, unknown>): number | null {
  const raw = source.schemaVersion ?? recordOf(source.project)?.schemaVersion
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) return null
  return raw
}

function arrayOf(value: unknown, field: string, log: IssueLog): unknown[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    log.add(`${field} 必须是数组`)
    return []
  }
  return value
}

function readStringArray(value: unknown, label: string, log: IssueLog): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    log.add(`${label} 必须是字符串数组`)
    return []
  }
  const result: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') {
      log.add(`${label} 中包含非字符串项`)
      continue
    }
    const trimmed = item.trim()
    if (trimmed.length > 0 && !result.includes(trimmed)) result.push(trimmed)
  }
  return result
}

function readText(value: unknown, label: string, log: IssueLog): string {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') {
    log.add(`${label} 必须是字符串`)
    return ''
  }
  return value
}

/** 性别是可选字段：缺失、null、空串都表示「未知」 */
function readGender(value: unknown, label: string, log: IssueLog): Gender | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (value === 'male' || value === 'female') return value
  log.add(`${label} 必须是 "male" 或 "female"（未知可省略）`)
  return undefined
}

function isoOrNow(value: unknown): string {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return new Date().toISOString()
  return value
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

class IssueLog {
  private items: string[] = []
  private total = 0

  add(message: string): void {
    this.total += 1
    if (this.items.length < MAX_REPORTED_ERRORS) this.items.push(message)
  }

  get failed(): boolean {
    return this.total > 0
  }

  toResult(): ParseFailure {
    const errors = [...this.items]
    const hidden = this.total - this.items.length
    if (hidden > 0) errors.push(`另有 ${hidden} 个问题未显示`)
    return { ok: false, errors }
  }
}
