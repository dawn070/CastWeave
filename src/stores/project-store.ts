import { create } from 'zustand'

import { mockGroups, mockPersons, mockProject, mockRelations } from '@/data/mock-data'
import { normalizeGroupDraft, normalizePersonDraft } from '@/lib/drafts'
import type { GroupDraft, PersonDraft } from '@/lib/drafts'
import { layoutPositions, primaryGroupOf } from '@/lib/graph-layout'
import { nextGroupColor } from '@/lib/group-options'
import { createId } from '@/lib/id'
import { placePerson } from '@/lib/node-placement'
import type { ProjectData } from '@/lib/project-file'
import { normalizeRelationDraft, type RelationDraft } from '@/lib/relations'
import { validateGroupDraft, validatePersonDraft, validateRelationDraft } from '@/lib/validation'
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
 * 项目数据仓库（阶段 4：纯内存）。
 *
 * - 所有实体 ID 由 createId 生成，与姓名、群体无关；
 * - 展示状态（选中、草稿、搜索、折叠）在 ui-store，画布坐标 NodeLayout 单独存放，
 *   不与人物基本信息混在一起（任务书 §5.5）；
 * - 每次结构性写入都更新时间戳；拖动节点只在松手时更新，避免拖动过程中时间戳抖动；
 * - 删除人物会级联删除其关系与坐标；删除关系不影响人物；
 * - 持久化在阶段 5 接入，刷新后回到 mock-data 的初始数据。
 */

export type CreateResult<T> = { ok: true; value: T } | { ok: false; error: string }

export interface DeleteSelection {
  personIds: string[]
  groupIds: string[]
  relationIds: string[]
}

export interface DeleteCounts {
  persons: number
  groups: number
  /** 显式删除的关系 + 因人物删除而级联删除的关系 */
  relations: number
}

interface ProjectState {
  project: Project
  groups: Group[]
  persons: Person[]
  relations: Relation[]
  layouts: NodeLayout[]
  /** 修改小说名称（空名称由调用方先拦截） */
  renameProject: (name: string) => void
  createPerson: (name: string, gender?: Gender | null) => CreateResult<Person>
  updatePerson: (id: string, draft: PersonDraft) => void
  deletePerson: (id: string) => void
  createGroup: (name: string, type?: GroupType) => CreateResult<Group>
  updateGroup: (id: string, draft: GroupDraft) => void
  deleteGroup: (id: string) => void
  createRelation: (draft: RelationDraft) => CreateResult<Relation>
  updateRelation: (id: string, draft: RelationDraft) => void
  deleteRelation: (id: string) => void
  addMembership: (personId: string, groupId: string) => void
  removeMembership: (personId: string, groupId: string) => void
  setPrimaryGroup: (personId: string, groupId: string) => void
  /** 拖动中的实时坐标；不更新时间戳，也不改 pinned */
  moveNode: (personId: string, x: number, y: number) => void
  /** 松手：写入坐标并标记 pinned（用户手动调整过） */
  commitNodeDrag: (personId: string, x: number, y: number) => void
  /** 多选拖动：把若干人物一起平移同样的位移（不刷新时间戳） */
  moveNodesBy: (personIds: string[], dx: number, dy: number) => void
  /** 多选拖动松手：这些人物全部置 pinned，时间戳只刷新一次 */
  commitNodesDrag: (personIds: string[]) => void
  /** 自动布局结果整体写回；touch=false 用于首次布局，不污染「更新于」 */
  applyLayouts: (layouts: NodeLayout[], options?: { touch?: boolean }) => void
  /** 整体替换项目数据（刷新恢复、JSON 导入）；不做清洗与增量布局 */
  loadProject: (data: ProjectData) => void
  /** 撤销：回到最近一次记录的修改之前；返回是否成功 */
  undo: () => boolean
  /** 离散操作前立即记录快照（CRUD、成员变更、删除等） */
  pushHistory: () => void
  /** 拖动 / 布局开始：先挂起快照，结束时再决定是否入栈 */
  beginHistory: () => void
  /** 拖动 / 布局结束：只有数据真的变化才入栈 */
  commitHistory: () => void
  /** 取消挂起的快照（例如点击群体标题条但没有拖动） */
  cancelHistory: () => void
  clearHistory: () => void
  /** 一次性删除多类实体；只产生一条撤销记录，供 Delete 快捷键使用 */
  deleteItems: (items: DeleteSelection) => DeleteCounts
}

const touch = (project: Project): Project => ({ ...project, updatedAt: new Date().toISOString() })

/** 撤销栈只保留最近 50 次操作；快照是纯数据，不含函数 */
const HISTORY_LIMIT = 50
let pastSnapshots: ProjectData[] = []
let pendingSnapshot: ProjectData | null = null
/** 批量删除时暂停内层操作的入栈，保证一次 Delete 只产生一条历史 */
let historySuspendDepth = 0

function captureData(state: ProjectState): ProjectData {
  // 数据全部是可序列化的纯对象；深拷贝避免后续不可变更新影响快照
  return JSON.parse(
    JSON.stringify({
      project: state.project,
      groups: state.groups,
      persons: state.persons,
      relations: state.relations,
      layouts: state.layouts,
    }),
  ) as ProjectData
}

function sameData(first: ProjectData, second: ProjectData): boolean {
  return JSON.stringify(first) === JSON.stringify(second)
}

function pushSnapshot(snapshot: ProjectData): void {
  pastSnapshots.push(snapshot)
  if (pastSnapshots.length > HISTORY_LIMIT) pastSnapshots.shift()
}

const replacePerson = (persons: Person[], next: Person): Person[] =>
  persons.map((person) => (person.id === next.id ? next : person))

/**
 * 主群体变化后只重放这一个人到新群体区域，其他节点坐标一律不动。
 * 布局还没生成（首次进入）时什么也不做：首次全量布局会统一放置。
 */
function repositionPerson(state: ProjectState, person: Person): NodeLayout[] {
  if (state.layouts.length === 0) return state.layouts
  const positions = layoutPositions(state.layouts)
  positions.delete(person.id)
  const point = placePerson({
    personId: person.id,
    groupIds: person.groupIds,
    persons: state.persons.filter((item) => item.id !== person.id),
    groups: state.groups,
    relations: state.relations,
    positions,
    strategy: 'cluster',
  })
  return state.layouts.map((layout) =>
    layout.personId === person.id ? { ...layout, x: point.x, y: point.y, pinned: false } : layout,
  )
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: mockProject,
  groups: mockGroups,
  persons: mockPersons,
  relations: mockRelations,
  layouts: [],

  renameProject: (name) => {
    const trimmed = name.trim()
    if (!trimmed || trimmed === get().project.name) return
    get().pushHistory()
    set((state) => ({ project: { ...touch(state.project), name: trimmed } }))
  },

  createPerson: (name, gender = null) => {
    const draft: PersonDraft = {
      name,
      gender,
      aliases: [],
      groupIds: [],
      description: '',
      notes: '',
    }
    const state = get()
    const errors = validatePersonDraft(draft, state.persons)
    if (errors.name) return { ok: false, error: errors.name }
    get().pushHistory()

    const person: Person = {
      id: createId('person'),
      projectId: state.project.id,
      name: draft.name.trim(),
      ...(gender ? { gender } : {}),
      aliases: [],
      groupIds: [],
      description: '',
      notes: '',
    }
    // 增量放置：只算这一个人的坐标，其它节点不动
    const point = placePerson({
      personId: person.id,
      groupIds: person.groupIds,
      persons: state.persons,
      groups: state.groups,
      relations: state.relations,
      positions: layoutPositions(state.layouts),
    })

    set((current) => ({
      persons: [...current.persons, person],
      // 首次自动布局尚未执行时先不写坐标，交给全量布局统一放置
      layouts:
        current.layouts.length > 0
          ? [
              ...current.layouts,
              {
                personId: person.id,
                projectId: person.projectId,
                x: point.x,
                y: point.y,
                pinned: false,
              },
            ]
          : current.layouts,
      project: touch(current.project),
    }))
    return { ok: true, value: person }
  },

  updatePerson: (id, draft) => {
    const before = get().persons.find((person) => person.id === id)
    if (!before) return
    const values = normalizePersonDraft(draft)
    const next: Person = { ...before, ...values, gender: values.gender ?? undefined }
    get().pushHistory()
    set((state) => ({
      persons: replacePerson(state.persons, next),
      layouts:
        primaryGroupOf(before) === primaryGroupOf(next)
          ? state.layouts
          : repositionPerson(state, next),
      project: touch(state.project),
    }))
  },

  deletePerson: (id) => {
    if (!get().persons.some((person) => person.id === id)) return
    get().pushHistory()
    set((state) => ({
      persons: state.persons.filter((person) => person.id !== id),
      // 关系依附于人物：人物被删除后，其关系一并删除
      relations: state.relations.filter(
        (relation) => relation.sourceId !== id && relation.targetId !== id,
      ),
      layouts: state.layouts.filter((layout) => layout.personId !== id),
      project: touch(state.project),
    }))
  },

  createGroup: (name, type = 'other') => {
    const draft: GroupDraft = {
      name,
      type,
      color: nextGroupColor(get().groups.map((group) => group.color)),
    }
    const errors = validateGroupDraft(draft, get().groups)
    if (errors.name) return { ok: false, error: errors.name }
    get().pushHistory()

    const group: Group = {
      id: createId('group'),
      projectId: get().project.id,
      name: draft.name.trim(),
      type,
      color: draft.color,
    }
    set((state) => ({ groups: [...state.groups, group], project: touch(state.project) }))
    return { ok: true, value: group }
  },

  updateGroup: (id, draft) => {
    if (!get().groups.some((group) => group.id === id)) return
    const values = normalizeGroupDraft(draft)
    get().pushHistory()
    set((state) => ({
      groups: state.groups.map((group) => (group.id === id ? { ...group, ...values } : group)),
      project: touch(state.project),
    }))
  },

  deleteGroup: (id) => {
    if (!get().groups.some((group) => group.id === id)) return
    get().pushHistory()
    set((state) => {
      const persons = state.persons.map((person) =>
        person.groupIds.includes(id)
          ? { ...person, groupIds: person.groupIds.filter((groupId) => groupId !== id) }
          : person,
      )
      // 主群体被删的人物要先落到新主群体，再写入结果
      let layouts = state.layouts
      for (const person of persons) {
        const before = state.persons.find((item) => item.id === person.id)
        if (before && primaryGroupOf(before) !== primaryGroupOf(person)) {
          layouts = repositionPerson({ ...state, persons, layouts }, person)
        }
      }
      return {
        groups: state.groups.filter((group) => group.id !== id),
        persons,
        layouts,
        project: touch(state.project),
      }
    })
  },

  createRelation: (draft) => {
    const errors = validateRelationDraft(draft, get().persons, get().relations)
    const firstError = errors.sourceId ?? errors.targetId ?? errors.type
    if (firstError) return { ok: false, error: firstError }
    get().pushHistory()

    const values = normalizeRelationDraft(draft)
    const relation: Relation = {
      id: createId('relation'),
      projectId: get().project.id,
      ...values,
    }
    set((state) => ({
      relations: [...state.relations, relation],
      project: touch(state.project),
    }))
    return { ok: true, value: relation }
  },

  updateRelation: (id, draft) => {
    if (!get().relations.some((relation) => relation.id === id)) return
    const values = normalizeRelationDraft(draft)
    get().pushHistory()
    set((state) => ({
      relations: state.relations.map((relation) =>
        relation.id === id ? { ...relation, ...values } : relation,
      ),
      project: touch(state.project),
    }))
  },

  deleteRelation: (id) => {
    if (!get().relations.some((relation) => relation.id === id)) return
    get().pushHistory()
    set((state) => ({
      relations: state.relations.filter((relation) => relation.id !== id),
      project: touch(state.project),
    }))
  },

  addMembership: (personId, groupId) => {
    const person = get().persons.find((item) => item.id === personId)
    if (!person || person.groupIds.includes(groupId)) return
    get().pushHistory()
    const next: Person = { ...person, groupIds: [...person.groupIds, groupId] }
    set((state) => ({
      persons: replacePerson(state.persons, next),
      // 原本没有群体时，新加入的群体就是主群体，人物需要落到该群体区域
      layouts:
        primaryGroupOf(person) === primaryGroupOf(next)
          ? state.layouts
          : repositionPerson(state, next),
      project: touch(state.project),
    }))
  },

  removeMembership: (personId, groupId) => {
    const person = get().persons.find((item) => item.id === personId)
    if (!person || !person.groupIds.includes(groupId)) return
    get().pushHistory()
    const next: Person = {
      ...person,
      groupIds: person.groupIds.filter((id) => id !== groupId),
    }
    set((state) => ({
      persons: replacePerson(state.persons, next),
      layouts:
        primaryGroupOf(person) === primaryGroupOf(next)
          ? state.layouts
          : repositionPerson(state, next),
      project: touch(state.project),
    }))
  },

  setPrimaryGroup: (personId, groupId) => {
    const person = get().persons.find((item) => item.id === personId)
    if (!person || !person.groupIds.includes(groupId) || person.groupIds[0] === groupId) return
    get().pushHistory()
    const next: Person = {
      ...person,
      groupIds: [groupId, ...person.groupIds.filter((id) => id !== groupId)],
    }
    set((state) => ({
      persons: replacePerson(state.persons, next),
      layouts: repositionPerson(state, next),
      project: touch(state.project),
    }))
  },

  moveNode: (personId, x, y) => {
    set((state) => ({
      layouts: state.layouts.map((layout) =>
        layout.personId === personId ? { ...layout, x, y } : layout,
      ),
    }))
  },

  commitNodeDrag: (personId, x, y) => {
    set((state) => ({
      layouts: state.layouts.map((layout) =>
        layout.personId === personId ? { ...layout, x, y, pinned: true } : layout,
      ),
      project: touch(state.project),
    }))
  },

  moveNodesBy: (personIds, dx, dy) => {
    if (personIds.length === 0) return
    const moving = new Set(personIds)
    set((state) => ({
      layouts: state.layouts.map((layout) =>
        moving.has(layout.personId) ? { ...layout, x: layout.x + dx, y: layout.y + dy } : layout,
      ),
    }))
  },

  commitNodesDrag: (personIds) => {
    if (personIds.length === 0) return
    const moving = new Set(personIds)
    set((state) => ({
      layouts: state.layouts.map((layout) =>
        moving.has(layout.personId) ? { ...layout, pinned: true } : layout,
      ),
      project: touch(state.project),
    }))
  },

  applyLayouts: (layouts, options) => {
    set((state) => ({
      layouts,
      project: options?.touch === false ? state.project : touch(state.project),
    }))
  },

  undo: () => {
    const snapshot = pastSnapshots.pop()
    if (!snapshot) return false
    pendingSnapshot = null
    historySuspendDepth += 1
    try {
      set({
        project: touch(snapshot.project),
        groups: snapshot.groups,
        persons: snapshot.persons,
        relations: snapshot.relations,
        layouts: snapshot.layouts,
      })
    } finally {
      historySuspendDepth -= 1
    }
    return true
  },

  pushHistory: () => {
    if (historySuspendDepth > 0) return
    pushSnapshot(captureData(get()))
    pendingSnapshot = null
  },

  beginHistory: () => {
    if (historySuspendDepth > 0 || pendingSnapshot) return
    pendingSnapshot = captureData(get())
  },

  commitHistory: () => {
    if (!pendingSnapshot) return
    const before = pendingSnapshot
    pendingSnapshot = null
    if (historySuspendDepth > 0) return
    if (sameData(before, captureData(get()))) return
    pushSnapshot(before)
  },

  cancelHistory: () => {
    pendingSnapshot = null
  },

  clearHistory: () => {
    pastSnapshots = []
    pendingSnapshot = null
    historySuspendDepth = 0
  },

  deleteItems: (items) => {
    const state = get()
    const personIds = items.personIds.filter((id) =>
      state.persons.some((person) => person.id === id),
    )
    const groupIds = items.groupIds.filter((id) => state.groups.some((group) => group.id === id))
    const relationIds = items.relationIds.filter((id) =>
      state.relations.some((relation) => relation.id === id),
    )
    if (personIds.length + groupIds.length + relationIds.length === 0) {
      return { persons: 0, groups: 0, relations: 0 }
    }

    const deletedPersons = new Set(personIds)
    const affectedRelations = new Set([
      ...relationIds,
      ...state.relations
        .filter(
          (relation) =>
            deletedPersons.has(relation.sourceId) || deletedPersons.has(relation.targetId),
        )
        .map((relation) => relation.id),
    ])

    // 一次批量删除只入栈一条历史；内层 deleteX 不再重复入栈
    get().pushHistory()
    historySuspendDepth += 1
    try {
      for (const id of relationIds) get().deleteRelation(id)
      for (const id of personIds) get().deletePerson(id)
      for (const id of groupIds) get().deleteGroup(id)
    } finally {
      historySuspendDepth -= 1
    }

    return {
      persons: personIds.length,
      groups: groupIds.length,
      relations: affectedRelations.size,
    }
  },

  loadProject: (data) => {
    // 导入 / 刷新恢复不是可撤销操作，历史从这里重新开始
    pastSnapshots = []
    pendingSnapshot = null
    historySuspendDepth = 0
    set({
      project: data.project,
      groups: data.groups,
      persons: data.persons,
      relations: data.relations,
      layouts: data.layouts,
    })
  },
}))
