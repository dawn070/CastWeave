import { create } from 'zustand'

import { equalGroupDraft, equalPersonDraft, groupToDraft, personToDraft } from '@/lib/drafts'
import type { GroupDraft, PersonDraft } from '@/lib/drafts'
import type { ViewState, ViewportState } from '@/lib/project-file'
import { useProjectStore } from '@/stores/project-store'
import type { Group, Person } from '@/types/models'

/**
 * 界面状态：搜索、选中、内联编辑草稿。
 *
 * 内联编辑采用「显式保存」：草稿只存在于这里，保存时才写回 project-store。
 * 有未保存修改时切换选中对象不会立刻生效，而是挂起为 pendingSelection，
 * 由确认弹窗决定「放弃修改」还是「继续编辑」。
 */

export type Selection =
  | { type: 'person'; id: string }
  | { type: 'group'; id: string }
  | { type: 'relation'; id: string }
  | null

export type EditSession =
  | { type: 'person'; id: string; baseline: PersonDraft; draft: PersonDraft }
  | { type: 'group'; id: string; baseline: GroupDraft; draft: GroupDraft }

/** 关系表单是模态弹窗：自身不参与「切换对象」守卫，关闭即丢弃 */
export type RelationDialogState =
  | { mode: 'create'; sourceId: string; targetId: string }
  | { mode: 'edit'; relationId: string }
  | null

export function isEditDirty(edit: EditSession | null): boolean {
  if (!edit) return false
  return edit.type === 'person'
    ? !equalPersonDraft(edit.baseline, edit.draft)
    : !equalGroupDraft(edit.baseline, edit.draft)
}

interface UiState {
  searchQuery: string
  /** 主选中：决定右栏显示哪个详情 */
  selection: Selection
  /** 多选时除主选中之外的项（ctrl+点击累积）；右栏仍显示主选中 */
  additionalSelection: Selection[]
  edit: EditSession | null
  relationDialog: RelationDialogState
  /** 有未保存修改时被挂起的跳转目标；null 表示没有待确认的跳转 */
  pendingSelection: { value: Selection } | null
  /** 画布上折叠的群体区域（展示状态，不属于群体数据） */
  collapsedGroupIds: string[]
  /** 最近一次的画布视口；随项目一起持久化，刷新后回到原位置 */
  viewport: ViewportState | null
  /** 画布需要重新应用视口的序号：导入/恢复数据时 +1 */
  viewportEpoch: number
  /** 左栏是否收起为图标窄栏（界面偏好，不写入项目数据） */
  sidebarCollapsed: boolean
  /** 搜索定位请求；canvas 依据 token 变化把视口移到该人物 */
  focusRequest: { personId: string; token: number } | null
  setSearchQuery: (query: string) => void
  setViewportState: (viewport: ViewportState) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleSidebar: () => void
  /** 整体替换项目时恢复视图状态，并清空选中/编辑/弹窗 */
  applyViewState: (viewState: ViewState) => void
  selectPerson: (id: string) => void
  selectGroup: (id: string) => void
  selectRelation: (id: string) => void
  /** ctrl+点击人物：加入或移出多选 */
  togglePersonSelection: (id: string) => void
  /** ctrl+点击群体标题条：加入或移出多选 */
  toggleGroupSelection: (id: string) => void
  /** 退出多选，只保留主选中 */
  clearAdditionalSelection: () => void
  clearSelection: () => void
  locatePerson: (id: string) => void
  toggleGroupCollapsed: (groupId: string) => void
  expandGroup: (groupId: string) => void
  startPersonEdit: (person: Person) => void
  startGroupEdit: (group: Group) => void
  updatePersonDraft: (patch: Partial<PersonDraft>) => void
  updateGroupDraft: (patch: Partial<GroupDraft>) => void
  saveEdit: () => void
  cancelEdit: () => void
  openRelationCreate: (sourceId: string, targetId?: string) => void
  openRelationEdit: (relationId: string) => void
  closeRelationDialog: () => void
  confirmPendingSelection: () => void
  cancelPendingSelection: () => void
  clearAfterDelete: () => void
}

/** 定位请求的递增序号，保证连续搜索同一个人也能重新居中 */
let focusToken = 0

const SIDEBAR_KEY = 'novelmap:sidebar-collapsed'

function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1'
  } catch {
    return false
  }
}

function writeSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0')
  } catch {
    // 存不下时只在本次会话生效
  }
}

function sameSelection(a: Selection, b: Selection): boolean {
  if (!a || !b) return a === b
  return a.type === b.type && a.id === b.id
}

export const useUiStore = create<UiState>((set, get) => {
  const requestSelection = (next: Selection) => {
    const state = get()
    if (state.pendingSelection) return
    // 点击当前选中行（包括正在编辑的对象）不退出编辑
    if (sameSelection(state.selection, next)) return
    if (isEditDirty(state.edit)) {
      set({ pendingSelection: { value: next } })
      return
    }
    // 普通点击是单选：顺带清掉多选
    set({ selection: next, additionalSelection: [], edit: null })
  }

  /**
   * ctrl+点击：在主选中之外累积/移除多选项。
   * 已经编辑中的草稿不参与多选（避免把未保存的修改带着走）。
   */
  const toggleSelection = (item: Exclude<Selection, null>) => {
    const state = get()
    if (state.pendingSelection || isEditDirty(state.edit)) return

    if (state.additionalSelection.some((current) => sameSelection(current, item))) {
      set({
        additionalSelection: state.additionalSelection.filter(
          (current) => !sameSelection(current, item),
        ),
      })
      return
    }

    if (sameSelection(state.selection, item)) {
      // ctrl+点击主选中：把它移出，主选中顺延到下一个
      const [next, ...rest] = state.additionalSelection
      set({ selection: next ?? null, additionalSelection: rest })
      return
    }

    if (!state.selection) {
      set({ selection: item, additionalSelection: [] })
      return
    }

    set({ additionalSelection: [...state.additionalSelection, item] })
  }

  return {
    searchQuery: '',
    selection: null,
    additionalSelection: [],
    edit: null,
    relationDialog: null,
    pendingSelection: null,
    collapsedGroupIds: [],
    viewport: null,
    viewportEpoch: 0,
    sidebarCollapsed: readSidebarCollapsed(),
    focusRequest: null,

    setSearchQuery: (query) => set({ searchQuery: query }),

    setViewportState: (viewport) => set({ viewport }),

    setSidebarCollapsed: (collapsed) => {
      writeSidebarCollapsed(collapsed)
      set({ sidebarCollapsed: collapsed })
    },

    toggleSidebar: () => {
      const collapsed = !get().sidebarCollapsed
      writeSidebarCollapsed(collapsed)
      set({ sidebarCollapsed: collapsed })
    },

    applyViewState: (viewState) =>
      set((state) => ({
        viewport: viewState.viewport,
        collapsedGroupIds: viewState.collapsedGroupIds,
        viewportEpoch: state.viewportEpoch + 1,
        selection: null,
        additionalSelection: [],
        edit: null,
        relationDialog: null,
        pendingSelection: null,
      })),
    selectPerson: (id) => requestSelection({ type: 'person', id }),
    selectGroup: (id) => requestSelection({ type: 'group', id }),
    selectRelation: (id) => requestSelection({ type: 'relation', id }),
    togglePersonSelection: (id) => toggleSelection({ type: 'person', id }),
    toggleGroupSelection: (id) => toggleSelection({ type: 'group', id }),
    clearAdditionalSelection: () => set({ additionalSelection: [] }),
    clearSelection: () => requestSelection(null),

    locatePerson: (id) => {
      focusToken += 1
      set({ focusRequest: { personId: id, token: focusToken } })
      requestSelection({ type: 'person', id })
    },

    toggleGroupCollapsed: (groupId) =>
      set((state) => ({
        collapsedGroupIds: state.collapsedGroupIds.includes(groupId)
          ? state.collapsedGroupIds.filter((id) => id !== groupId)
          : [...state.collapsedGroupIds, groupId],
      })),

    expandGroup: (groupId) =>
      set((state) => ({
        collapsedGroupIds: state.collapsedGroupIds.filter((id) => id !== groupId),
      })),

    startPersonEdit: (person) =>
      set({
        selection: { type: 'person', id: person.id },
        edit: {
          type: 'person',
          id: person.id,
          baseline: personToDraft(person),
          draft: personToDraft(person),
        },
      }),

    startGroupEdit: (group) =>
      set({
        selection: { type: 'group', id: group.id },
        edit: {
          type: 'group',
          id: group.id,
          baseline: groupToDraft(group),
          draft: groupToDraft(group),
        },
      }),

    updatePersonDraft: (patch) => {
      const { edit } = get()
      if (edit?.type !== 'person') return
      set({ edit: { ...edit, draft: { ...edit.draft, ...patch } } })
    },

    updateGroupDraft: (patch) => {
      const { edit } = get()
      if (edit?.type !== 'group') return
      set({ edit: { ...edit, draft: { ...edit.draft, ...patch } } })
    },

    saveEdit: () => {
      const { edit } = get()
      if (!edit) return
      const project = useProjectStore.getState()
      if (edit.type === 'person') project.updatePerson(edit.id, edit.draft)
      else project.updateGroup(edit.id, edit.draft)
      set({ edit: null })
    },

    cancelEdit: () => set({ edit: null }),

    openRelationCreate: (sourceId, targetId = '') =>
      set({ relationDialog: { mode: 'create', sourceId, targetId } }),

    openRelationEdit: (relationId) => set({ relationDialog: { mode: 'edit', relationId } }),

    closeRelationDialog: () => set({ relationDialog: null }),

    confirmPendingSelection: () => {
      const { pendingSelection } = get()
      if (!pendingSelection) return
      set({ selection: pendingSelection.value, edit: null, pendingSelection: null })
    },

    cancelPendingSelection: () => set({ pendingSelection: null }),

    clearAfterDelete: () =>
      set({
        selection: null,
        additionalSelection: [],
        edit: null,
        relationDialog: null,
        pendingSelection: null,
      }),
  }
})
