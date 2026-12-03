import { mockGroups, mockPersons, mockProject } from '@/data/mock-data'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

/**
 * 每个测试前恢复初始数据，避免用例互相污染。
 *
 * 关系固定从空开始：示例项目自带的 18 条演示关系由 e2e 验证，
 * 单元测试专注于 CRUD 与布局逻辑，不依赖示例关系的内容。
 */
export function resetStores() {
  useProjectStore.setState({
    project: { ...mockProject },
    groups: mockGroups.map((group) => ({ ...group })),
    persons: mockPersons.map((person) => ({
      ...person,
      aliases: [...person.aliases],
      groupIds: [...person.groupIds],
    })),
    relations: [],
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
