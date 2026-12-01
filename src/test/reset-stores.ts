import { mockGroups, mockPersons, mockProject, mockRelations } from '@/data/mock-data'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

/** 每个测试前恢复初始数据，避免用例互相污染 */
export function resetStores() {
  useProjectStore.setState({
    project: { ...mockProject },
    groups: mockGroups.map((group) => ({ ...group })),
    persons: mockPersons.map((person) => ({
      ...person,
      aliases: [...person.aliases],
      groupIds: [...person.groupIds],
    })),
    relations: mockRelations.map((relation) => ({ ...relation })),
    layouts: [],
  })
  useProjectStore.getState().clearHistory()
  useUiStore.setState({
    searchQuery: '',
    selection: null,
    additionalSelection: [],
    edit: null,
    relationDialog: null,
    pendingSelection: null,
    collapsedGroupIds: [],
    viewport: null,
    viewportEpoch: 0,
    sidebarCollapsed: false,
    focusRequest: null,
  })
}
